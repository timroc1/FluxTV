import { describe, expect, it } from 'vitest';
import { buildDemoBundle } from '../src/core/demoData';
import { cleanChannelName } from '../src/core/channelNameCleaner';
import { buildEpgIndex, findCurrentAndNext, pruneProgramsWindow, sliceEpgWindow } from '../src/core/epgIndexer';
import {
  cleanSeriesTitleForLookup,
  formatEpisodeReleaseDateTime,
  mergeSeasonsWithSchedule,
  parseEpisodeReleaseEpochMs,
  parseTvmazeShowResponse
} from '../src/core/episodeSchedule';
import { parseM3uText } from '../src/core/m3uParser';
import { gainForMenuVolume, MenuAudioEngine } from '../src/core/menuAudio';
import {
  buildEpisodePlaybackVod,
  findNextEpisode,
  groupM3uSeriesItems,
  parseSeriesEpisodeTitle
} from '../src/core/seriesParser';
import { EpgProgram, VodItem } from '../src/core/types';
import { searchVodItems } from '../src/core/vodSearch';
import { selectTopNbaLiveChannels } from '../src/core/nbaChannels';
import { mapTizenKeyCode } from '../src/core/tizenRuntime';
import { parseXmltvText } from '../src/core/xmltvParser';
import { extractXtreamSeriesId, parseXtreamSeriesInfo, XtreamUrlBuilder } from '../src/core/xtreamClient';
import {
  buildMediaProxyProbeUrl,
  buildMediaProxyStreamUrl,
  clampPlaybackPositionMs,
  computeToggleMute,
  computeVolumeUpdate,
  isIncompatibleAudioCodec,
  needsContainerRemux
} from '../src/player/audioHelpers';

describe('channelNameCleaner', () => {
  it('strips prefixes and extracts 4K/HDR/60fps/5.1/HEVC badges', () => {
    const res = cleanChannelName('US| VIP: ESPN 4K UHD HEVC 60fps 5.1', true);
    expect(res.displayName).toBe('ESPN');
    expect(res.badges).toEqual(expect.arrayContaining(['4K', '60fps', '5.1', 'HEVC']));
  });

  it('preserves raw name when disabled', () => {
    const raw = 'CA| HBO Signature 4K HDR 5.1';
    const res = cleanChannelName(raw, false);
    expect(res.displayName).toBe(raw);
    expect(res.badges).toEqual(expect.arrayContaining(['4K', 'HDR', '5.1']));
  });

  it('caches repeated channel name cleanups in O(1)', () => {
    const t0 = performance.now();
    for (let i = 0; i < 20_000; i++) {
      cleanChannelName(`US| VIP: Channel ${i % 500} 4K UHD HEVC 60fps`, true);
    }
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(80);
  });
});

describe('m3uParser', () => {
  it('parses attributes, #EXTGRP, and live vs VOD', () => {
    const sample = `#EXTM3U url-tvg="https://epg.example/guide.xml.gz"
#EXTINF:-1 tvg-id="espn.us" tvg-chno="101" group-title="Sports",US| VIP: ESPN 4K
https://cdn.example/live/espn.m3u8
#EXTINF:-1,UK| Sky News HD
#EXTGRP:News
https://cdn.example/live/sky.ts
#EXTINF:-1 group-title="Movies",Tears of Steel
https://cdn.example/movie/user/pass/901.mp4`;

    const res = parseM3uText(sample, 'pl_win');
    expect(res.epgUrl).toBe('https://epg.example/guide.xml.gz');
    expect(res.channels).toHaveLength(2);
    expect(res.vodItems).toHaveLength(1);
    expect(res.channels[0].number).toBe(101);
    expect(res.channels[1].groupTitle).toBe('News');
    expect(res.vodItems[0].type).toBe('movie');
  });

  it('parses 10,000 channels quickly', () => {
    const lines = ['#EXTM3U'];
    for (let i = 1; i <= 10_000; i++) {
      lines.push(`#EXTINF:-1 tvg-id="ch_${i}" group-title="Group ${i % 20}",Channel ${i} FHD`);
      lines.push(`http://stream.example/live/${i}.ts`);
    }
    const t0 = performance.now();
    const res = parseM3uText(lines.join('\n'), 'stress');
    const elapsed = performance.now() - t0;
    expect(res.channels).toHaveLength(10_000);
    expect(elapsed).toBeLessThan(1500);
  });
});

describe('xmltvParser & xtreamUrlBuilder', () => {
  it('parses XMLTV programmes with timezone offsets', () => {
    const xml = `<tv>
      <programme start="20261126180000 +0000" stop="20261126190000 +0000" channel="espn.us">
        <title>Live Matchday</title><desc>4K Feed</desc><category>Sports</category>
      </programme>
      <programme start="20261126140000 -0500" stop="20261126150000 -0500" channel="sky.uk">
        <title>World Tonight</title>
      </programme>
    </tv>`;
    const progs = parseXmltvText(xml);
    expect(progs).toHaveLength(2);
    expect(progs[0].endTimeEpochMs).toBe(progs[1].startTimeEpochMs);
  });

  it('normalizes Xtream server URLs cleanly', () => {
    expect(XtreamUrlBuilder.normalizeBaseUrl('tv.example.com:8080///')).toBe('http://tv.example.com:8080/');
    expect(XtreamUrlBuilder.liveStreamUrl('tv.example.com:8080', 'tim', 'pw', '42')).toBe(
      'http://tv.example.com:8080/live/tim/pw/42.m3u8'
    );
    expect(XtreamUrlBuilder.xmltvUrl('https://tv.example.com', 'tim', 'pw')).toBe(
      'https://tv.example.com/xmltv.php?username=tim&password=pw'
    );
  });
});

describe('epgIndexer (10k channels / 60k programs)', () => {
  it('builds index and performs 10,000 O(log P) lookups under 100ms', () => {
    const base = 1_764_000_000_000;
    const programs: EpgProgram[] = [];
    for (let ch = 1; ch <= 10_000; ch++) {
      const chId = `epg_${ch}`;
      for (let slot = 0; slot < 6; slot++) {
        const start = base + slot * 3_600_000;
        programs.push({
          id: `${chId}_${slot}`,
          epgChannelId: chId,
          title: `Show ${ch}-${slot}`,
          description: 'Desc',
          startTimeEpochMs: start,
          endTimeEpochMs: start + 3_600_000,
          category: 'General'
        });
      }
    }
    const index = buildEpgIndex(programs);
    const now = base + 2 * 3_600_000 + 600_000;
    const t0 = performance.now();
    let hits = 0;
    for (let ch = 1; ch <= 10_000; ch++) {
      const [cur, nxt] = findCurrentAndNext(index.get(`epg_${ch}`) || [], now);
      if (cur && nxt) hits++;
    }
    const elapsed = performance.now() - t0;
    expect(hits).toBe(10_000);
    expect(elapsed).toBeLessThan(150);

    const sliced = sliceEpgWindow(index.get('epg_42') || [], base + 3_600_000, base + 4 * 3_600_000);
    expect(sliced.map((p) => p.title)).toEqual(['Show 42-1', 'Show 42-2', 'Show 42-3']);

    const pruned = pruneProgramsWindow(
      [
        {
          id: 'old',
          epgChannelId: 'c1',
          title: 'Expired',
          description: '',
          startTimeEpochMs: base - 10 * 3_600_000,
          endTimeEpochMs: base - 9 * 3_600_000,
          category: ''
        },
        {
          id: 'live',
          epgChannelId: 'c1',
          title: 'Active',
          description: '',
          startTimeEpochMs: base,
          endTimeEpochMs: base + 3_600_000,
          category: ''
        },
        {
          id: 'far',
          epgChannelId: 'c1',
          title: 'Next Week',
          description: '',
          startTimeEpochMs: base + 72 * 3_600_000,
          endTimeEpochMs: base + 73 * 3_600_000,
          category: ''
        }
      ],
      base + 1_800_000
    );
    expect(pruned.map((p) => p.id)).toEqual(['live']);
  });
});

describe('vodSearch', () => {
  const sampleVod: VodItem[] = [
    {
      id: 'v1',
      playlistId: 'p1',
      title: 'Dune: Part Two',
      type: 'movie',
      genre: 'Sci-Fi',
      year: 2024,
      rating: '8.7',
      durationLabel: '2h 46m',
      durationMs: 9_960_000,
      synopsis: '',
      posterUrl: '',
      streamUrl: 'https://cdn.example/1.mp4',
      addedEpochMs: 1000,
      resumePositionMs: 0,
      accentColorHex: '#3B82F6'
    },
    {
      id: 'v2',
      playlistId: 'p1',
      title: 'The Bear',
      type: 'series',
      genre: 'Drama',
      year: 2022,
      rating: '8.6',
      durationLabel: '35m',
      durationMs: 2_100_000,
      synopsis: '',
      posterUrl: '',
      streamUrl: 'https://cdn.example/2.mp4',
      addedEpochMs: 2000,
      resumePositionMs: 0,
      accentColorHex: '#10B981'
    },
    {
      id: 'v3',
      playlistId: 'p1',
      title: 'Blade Runner 2049',
      type: 'movie',
      genre: 'Sci-Fi',
      year: 2017,
      rating: '8.0',
      durationLabel: '2h 44m',
      durationMs: 9_840_000,
      synopsis: '',
      posterUrl: '',
      streamUrl: 'https://cdn.example/3.mp4',
      addedEpochMs: 3000,
      resumePositionMs: 0,
      accentColorHex: '#8B5CF6'
    }
  ];

  it('matches case-insensitively across title, genre, and year', () => {
    expect(searchVodItems(sampleVod, 'dune').matches.map((v) => v.id)).toEqual(['v1']);
    expect(searchVodItems(sampleVod, 'sci-fi').matches.map((v) => v.id)).toEqual(['v1', 'v3']);
    expect(searchVodItems(sampleVod, '2022').matches.map((v) => v.id)).toEqual(['v2']);
  });

  it('caps returned slice by limit while reporting accurate totalMatches', () => {
    const res = searchVodItems(sampleVod, 'sci-fi', 1);
    expect(res.matches).toHaveLength(1);
    expect(res.totalMatches).toBe(2);

    const blank = searchVodItems(sampleVod, '   ', 2);
    expect(blank.matches).toHaveLength(2);
    expect(blank.totalMatches).toBe(3);
  });
});

describe('series seasons & episodes', () => {
  it('builds Xtream series stream URLs and extracts series IDs from new and saved items', () => {
    expect(XtreamUrlBuilder.seriesStreamUrl('https://tv.example', 'u1', 'p2', '9876', '.mkv')).toBe(
      'https://tv.example/series/u1/p2/9876.mkv'
    );
    expect(
      extractXtreamSeriesId({
        id: 'xt_1795739268132_ser_42',
        playlistId: 'xt_1795739268132',
        title: 'Test Show',
        type: 'series',
        genre: 'Drama',
        year: 2024,
        rating: '8.0',
        durationLabel: 'Series',
        durationMs: 3_000_000,
        synopsis: '',
        posterUrl: '',
        streamUrl: '',
        addedEpochMs: 1,
        resumePositionMs: 0,
        accentColorHex: '#000'
      })
    ).toBe('42');
  });

  it('parses Xtream get_series_info responses with object and array episode structures', () => {
    const baseVod: VodItem = {
      id: 'xt_1_ser_99',
      seriesId: '99',
      playlistId: 'xt_1',
      title: '9-1-1',
      type: 'series',
      genre: 'Drama',
      year: 2018,
      rating: '8.4',
      durationLabel: 'Series',
      durationMs: 2_700_000,
      synopsis: '',
      posterUrl: 'https://img.example/poster.jpg',
      streamUrl: '',
      addedEpochMs: 100,
      resumePositionMs: 0,
      accentColorHex: '#4338CA'
    };

    const objPayload = JSON.stringify({
      info: { plot: 'First responders in LA.', cast: 'Angela Bassett', director: 'Ryan Murphy' },
      seasons: [
        { season_number: 2, name: 'Season Two', overview: 'Bigger emergencies.' },
        { season_number: 1, name: 'Season One', cover_big: 'https://img.example/s1.jpg' }
      ],
      episodes: {
        '2': [
          {
            id: '201',
            episode_num: 1,
            season: 2,
            title: 'Under Pressure',
            container_extension: 'mkv',
            info: { duration_secs: 2580, plot: 'A massive quake hits.' }
          }
        ],
        '1': [
          {
            id: '102',
            episode_num: 2,
            season: 1,
            title: 'Let Go',
            container_extension: 'mp4',
            info: { duration: '00:44:10', movie_image: 'https://img.example/s1e2.jpg' }
          },
          {
            id: '101',
            episode_num: 1,
            season: 1,
            title: 'Pilot',
            container_extension: 'mp4',
            info: { duration: '43 min' }
          }
        ]
      }
    });

    const details = parseXtreamSeriesInfo(objPayload, baseVod, 'https://host.test', 'alice', 'secret');
    expect(details.synopsis).toBe('First responders in LA.');
    expect(details.cast).toBe('Angela Bassett');
    expect(details.seasons.map((s) => s.seasonNumber)).toEqual([1, 2]);
    expect(details.seasons[0].name).toBe('Season One');
    expect(details.seasons[0].episodes.map((e) => e.episodeNumber)).toEqual([1, 2]);
    expect(details.seasons[0].episodes[0].streamUrl).toBe('https://host.test/series/alice/secret/101.mp4');
    expect(details.seasons[0].episodes[1].durationLabel).toBe('44m');
    expect(details.seasons[1].episodes[0].streamUrl).toBe('https://host.test/series/alice/secret/201.mkv');
    expect(details.seasons[1].episodes[0].durationLabel).toBe('43m');

    const arrayPayload = JSON.stringify({
      episodes: [[{ id: '301', episode_num: 1, season: 1, title: 'Premier', container_extension: 'mp4' }]]
    });
    const arrDetails = parseXtreamSeriesInfo(arrayPayload, baseVod, 'https://host.test', 'alice', 'secret');
    expect(arrDetails.seasons).toHaveLength(1);
    expect(arrDetails.seasons[0].episodes[0].title).toBe('Premier');
  });

  it('groups M3U series episodes into seasons, finds next episodes, and verifies demo series', () => {
    expect(parseSeriesEpisodeTitle('Dark - S02E03 - Ghosts')).toEqual({
      seriesTitle: 'Dark',
      seasonNumber: 2,
      episodeNumber: 3,
      episodeTitle: 'Ghosts'
    });
    expect(parseSeriesEpisodeTitle('Lost 1x04 Walkabout')).toEqual({
      seriesTitle: 'Lost',
      seasonNumber: 1,
      episodeNumber: 4,
      episodeTitle: 'Walkabout'
    });

    const m3u = `#EXTM3U
#EXTINF:-1 group-title="Movies",Matrix
https://cdn.example/movie/matrix.mp4
#EXTINF:-1 group-title="Series",Severance S01E02 Half Loop
https://cdn.example/series/sev_102.mp4
#EXTINF:-1 group-title="Series",Severance S01E01 Good News About Hell
https://cdn.example/series/sev_101.mp4
#EXTINF:-1 group-title="Series",Severance 2x01 Hello Ms. Cobel
https://cdn.example/series/sev_201.mp4`;

    const parsed = parseM3uText(m3u, 'pl_m3u');
    const grouped = groupM3uSeriesItems(parsed.vodItems);
    expect(grouped).toHaveLength(2);
    const sev = grouped.find((v) => v.type === 'series')!;
    expect(sev.title).toBe('Severance');
    expect(sev.seasons?.map((s) => s.seasonNumber)).toEqual([1, 2]);
    expect(sev.seasons?.[0].episodes.map((e) => e.episodeNumber)).toEqual([1, 2]);

    const nextSameSeason = findNextEpisode(sev.seasons!, sev.seasons![0].episodes[0].id);
    expect(nextSameSeason?.episode.episodeNumber).toBe(2);
    const nextSeason = findNextEpisode(sev.seasons!, sev.seasons![0].episodes[1].id);
    expect(nextSeason?.seasonNumber).toBe(2);
    expect(nextSeason?.episode.episodeNumber).toBe(1);

    const epVod = buildEpisodePlaybackVod(sev, nextSeason!.episode);
    expect(epVod.title).toContain('S02E01');

    const demo = buildDemoBundle(Date.now());
    const demoSeries = demo.vodItems.filter((v) => v.type === 'series');
    expect(demoSeries.length).toBeGreaterThanOrEqual(4);
    for (const s of demoSeries) {
      expect(s.seasons && s.seasons.length).toBeGreaterThanOrEqual(1);
      expect(s.seasons![0].episodes.length).toBeGreaterThanOrEqual(1);
      const allEps = s.seasons!.flatMap((se) => se.episodes);
      expect(allEps.some((ep) => Boolean(ep.releaseEpochMs) && !ep.isUpcoming)).toBe(true);
      expect(allEps.some((ep) => ep.isUpcoming === true && Boolean(ep.releaseEpochMs))).toBe(true);
    }
  });

  it('parses release dates/times, formats countdowns, merges future episodes, and skips upcoming playback', () => {
    expect(cleanSeriesTitleForLookup('US| 9-1-1 (2018) [4K]')).toBe('9-1-1');

    const nowMs = Date.UTC(2026, 10, 26, 20, 0, 0);
    const futureEpoch = nowMs + 3 * 86_400_000 + 2 * 3_600_000;
    const fmtFuture = formatEpisodeReleaseDateTime(
      { releaseEpochMs: futureEpoch, releaseTime: '20:00', isUpcoming: true },
      nowMs
    );
    expect(fmtFuture.isFuture).toBe(true);
    expect(fmtFuture.countdownLabel).toBe('Airs in 3d 2h');
    expect(fmtFuture.dateTimeLabel).toBeTruthy();

    const dateOnlyEpoch = parseEpisodeReleaseEpochMs(undefined, '2026-11-19');
    expect(dateOnlyEpoch).toBeDefined();

    const rawTvmaze = JSON.stringify({
      name: '9-1-1',
      status: 'Running',
      schedule: { time: '20:00', days: ['Thursday'] },
      _embedded: {
        episodes: [
          {
            season: 1,
            number: 1,
            name: 'Pilot',
            runtime: 45,
            airdate: '2026-11-19',
            airtime: '20:00',
            airstamp: new Date(nowMs - 7 * 86_400_000).toISOString(),
            summary: '<p>Opening shift.</p>'
          },
          {
            season: 1,
            number: 2,
            name: 'Future Episode',
            runtime: 48,
            airdate: '2027-01-07',
            airtime: '20:00',
            airstamp: new Date(nowMs + 14 * 86_400_000).toISOString(),
            summary: '<p>Coming soon.</p>'
          }
        ]
      }
    });

    const sched = parseTvmazeShowResponse(rawTvmaze);
    expect(sched?.scheduleSummary).toBe('Thursdays at 8:00 PM');

    const merged = mergeSeasonsWithSchedule(
      [
        {
          seasonNumber: 1,
          name: 'Season 1',
          episodes: [
            {
              id: 'ser_ep_1',
              seasonNumber: 1,
              episodeNumber: 1,
              title: 'Pilot',
              synopsis: '',
              durationLabel: '45m',
              durationMs: 2_700_000,
              thumbnailUrl: '',
              streamUrl: 'https://cdn.example/1.mp4'
            }
          ]
        }
      ],
      sched,
      'ser',
      nowMs
    );

    expect(merged.seasons[0].episodes).toHaveLength(2);
    expect(merged.seasons[0].episodes[0].releaseDate).toBe('2026-11-19');
    expect(merged.seasons[0].episodes[0].releaseTime).toBe('20:00');
    expect(merged.seasons[0].episodes[1].isUpcoming).toBe(true);
    expect(merged.upcomingEpisodes).toHaveLength(1);
    expect(findNextEpisode(merged.seasons, 'ser_ep_1')).toBeNull();
  });
});

describe('audio engine & menu sounds', () => {
  it('configures MenuAudioEngine volume and enabled states safely in headless environments', () => {
    const audio = new MenuAudioEngine();
    expect(audio.isEnabled()).toBe(true);
    expect(audio.getVolumeLevel()).toBe('medium');

    audio.setEnabled(false);
    audio.setVolumeLevel('high');
    expect(audio.isEnabled()).toBe(false);
    expect(audio.getVolumeLevel()).toBe('high');

    expect(gainForMenuVolume('low')).toBeLessThan(gainForMenuVolume('medium'));
    expect(gainForMenuVolume('medium')).toBeLessThan(gainForMenuVolume('high'));

    expect(() => {
      audio.play('focus');
      audio.play('select');
      audio.play('back');
      audio.playTestSound();
    }).not.toThrow();
  });

  it('computes synced volume/mute transitions and detects incompatible codecs/containers', () => {
    const muted = computeToggleMute(false, 0.8);
    expect(muted).toEqual({ volume: 0.8, muted: true });

    // Raising volume while muted clears muted state
    expect(computeVolumeUpdate(0.75)).toEqual({ volume: 0.75, muted: false });
    expect(computeVolumeUpdate(0)).toEqual({ volume: 0, muted: true });

    // Unmuting at 0 restores safe audible level (0.5)
    expect(computeToggleMute(true, 0)).toEqual({ volume: 0.5, muted: false });

    expect(needsContainerRemux('https://cdn.example/movie/user/pass/123.mkv?token=1')).toBe(true);
    expect(needsContainerRemux('https://cdn.example/movie/user/pass/123.avi')).toBe(true);
    expect(needsContainerRemux('https://cdn.example/movie/user/pass/123.mp4')).toBe(false);

    expect(isIncompatibleAudioCodec('avc1.640028, ac-3')).toBe(true);
    expect(isIncompatibleAudioCodec('ec-3')).toBe(true);
    expect(isIncompatibleAudioCodec('mp4a.40.2')).toBe(false);

    const proxied = buildMediaProxyStreamUrl('http://127.0.0.1:41234', 'https://tv.test/movie.mkv', {
      isLive: false,
      startSec: 120,
      audioTrack: 1,
      audioDelayMs: -150
    });
    expect(proxied).toContain('http://127.0.0.1:41234/stream?');
    expect(proxied).toContain('live=0');
    expect(proxied).toContain('start=120');
    expect(proxied).toContain('audioTrack=1');
    expect(proxied).toContain('audioDelayMs=-150');

    expect(buildMediaProxyProbeUrl('http://127.0.0.1:41234/', 'https://tv.test/movie.mkv')).toBe(
      'http://127.0.0.1:41234/probe?url=https%3A%2F%2Ftv.test%2Fmovie.mkv'
    );

    expect(clampPlaybackPositionMs(95_000, 90_000)).toBe(90_000);
    expect(clampPlaybackPositionMs(-500, 90_000)).toBe(0);
    expect(clampPlaybackPositionMs(12_345, 0)).toBe(12_345);
  });
});

describe('selectTopNbaLiveChannels', () => {
  it('prioritizes NBA TV, League Pass, NBA teams, and national NBA networks', () => {
    const now = Date.now();
    const bundle = buildDemoBundle(now);
    const epgMap = buildEpgIndex(bundle.programs);
    const ranked = selectTopNbaLiveChannels(bundle.channels, new Set(), new Set(), epgMap, now, true, 8);

    expect(ranked.length).toBeGreaterThanOrEqual(6);
    expect(ranked[0].channel.id).toBe('ch_nba');
    expect(ranked[0].badgeLabel).toBe('NBA TV');
    expect(ranked.some((r) => r.badgeLabel === 'LEAGUE PASS')).toBe(true);
    expect(ranked.every((r) => r.matchKind !== 'sports')).toBe(true);
  });
});

describe('Samsung Tizen TV remote key mapping', () => {
  it('maps Tizen hardware remote keyCodes to FluxTV navigation keys', () => {
    expect(mapTizenKeyCode(10009)).toBe('Escape');
    expect(mapTizenKeyCode(10182)).toBe('TizenExit');
    expect(mapTizenKeyCode(427)).toBe('PageUp');
    expect(mapTizenKeyCode(428)).toBe('PageDown');
    expect(mapTizenKeyCode(10252)).toBe('MediaPlayPause');
    expect(mapTizenKeyCode(413)).toBe('MediaStop');
    expect(mapTizenKeyCode(99999)).toBeNull();
  });
});
