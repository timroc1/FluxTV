import { Channel, EpgProgram, PlaylistSource, VodEpisode, VodItem, VodSeason } from './types';

export const DEMO_PLAYLIST_ID = 'demo-playlist-1';

const STREAM_BIG_BUCK_BUNNY = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const STREAM_TEARS_OF_STEEL =
  'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8';
const STREAM_APPLE_BIPBOP =
  'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8';
const STREAM_SINTEL_DASH =
  'https://bitmovin-a.akamaihd.net/content/MI201109210084_1/mpds/f08e80da-bf1d-4e3d-8899-f0f6155f6efa.mpd';
const STREAM_ANGEL_ONE = 'https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8';
const STREAM_SYNTHETIC_MP4 =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4';
const STREAM_ELEPHANTS_MP4 =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4';

function buildDemoSeasons(
  seriesId: string,
  seriesTitle: string,
  seasonCount: number,
  streams: string[],
  nowMs: number
): VodSeason[] {
  const episodeNames = [
    'Signal Lost',
    'Orbital Drift',
    'Threshold',
    'Glass Horizon',
    'Dark Relay',
    'First Contact'
  ];
  const seasons: VodSeason[] = [];
  const baseDate = new Date(nowMs);
  baseDate.setHours(20, 0, 0, 0);
  const weekMs = 7 * 86_400_000;
  const toYmd = (epoch: number) => {
    const d = new Date(epoch);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  for (let s = 1; s <= seasonCount; s += 1) {
    const episodes: VodEpisode[] = Array.from({ length: 4 }, (_, idx) => {
      const epNum = idx + 1;
      const streamUrl = streams[(s + idx) % streams.length];
      const weeksAgo = (seasonCount - s) * 6 + (5 - epNum);
      const releaseEpochMs = baseDate.getTime() - weeksAgo * weekMs;
      return {
        id: `${seriesId}_s${String(s).padStart(2, '0')}e${String(epNum).padStart(2, '0')}`,
        episodeNumber: epNum,
        seasonNumber: s,
        title: episodeNames[(s + idx) % episodeNames.length],
        synopsis: `${seriesTitle} — Season ${s}, Episode ${epNum}. High-stakes chapter streaming in full HD.`,
        durationLabel: `${42 + ((s + epNum) % 9)}m`,
        durationMs: (42 + ((s + epNum) % 9)) * 60_000,
        thumbnailUrl: '',
        streamUrl,
        rating: '8.7',
        releaseDate: toYmd(releaseEpochMs),
        releaseTime: '20:00',
        releaseEpochMs
      };
    });

    if (s === seasonCount) {
      const futureOffsetsDays = [3, 10];
      futureOffsetsDays.forEach((daysAhead, offsetIdx) => {
        const epNum = 5 + offsetIdx;
        const releaseEpochMs = baseDate.getTime() + daysAhead * 86_400_000;
        episodes.push({
          id: `${seriesId}_s${String(s).padStart(2, '0')}e${String(epNum).padStart(2, '0')}_upcoming`,
          episodeNumber: epNum,
          seasonNumber: s,
          title: offsetIdx === 0 ? 'Echoes Ahead' : 'Beyond the Meridian',
          synopsis: `Upcoming premiere for ${seriesTitle} Season ${s}, Episode ${epNum}.`,
          durationLabel: '48m',
          durationMs: 48 * 60_000,
          thumbnailUrl: '',
          streamUrl: '',
          rating: '',
          releaseDate: toYmd(releaseEpochMs),
          releaseTime: '20:00',
          releaseEpochMs,
          isUpcoming: true
        });
      });
    }

    seasons.push({
      seasonNumber: s,
      name: `Season ${s}`,
      overview: `Season ${s} of ${seriesTitle}.`,
      episodes
    });
  }
  return seasons;
}

export function buildDemoBundle(nowMs = Date.now()): {
  playlist: PlaylistSource;
  channels: Channel[];
  programs: EpgProgram[];
  vodItems: VodItem[];
} {
  const ch = (
    id: string,
    number: number,
    rawName: string,
    groupTitle: string,
    streamUrl: string,
    isFavorite = false
  ): Channel => ({
    id,
    playlistId: DEMO_PLAYLIST_ID,
    number,
    rawName,
    groupTitle,
    streamUrl,
    logoUrl: '',
    epgChannelId: id,
    isFavorite,
    isHidden: false
  });

  const channels: Channel[] = [
    ch('ch_nba', 101, 'US| VIP: NBA TV 4K UHD 60fps', 'NBA Live', STREAM_ANGEL_ONE, true),
    ch('ch_nba_lp1', 102, 'US| NBA League Pass 1: Lakers vs Celtics FHD 60fps', 'NBA Live', STREAM_BIG_BUCK_BUNNY, true),
    ch('ch_espn', 103, 'US| VIP: ESPN NBA Live 4K UHD HEVC 60fps 5.1', 'NBA Live', STREAM_BIG_BUCK_BUNNY, true),
    ch('ch_tnt_nba', 104, 'US| TNT NBA Tip-Off FHD 60fps 5.1', 'NBA Live', STREAM_TEARS_OF_STEEL, true),
    ch('ch_nba_lp2', 105, 'US| NBA League Pass 2: Warriors vs Nuggets FHD 60fps', 'NBA Live', STREAM_APPLE_BIPBOP),
    ch('ch_abc_nba', 106, 'US| ABC NBA Primetime FHD 60fps', 'NBA Live', STREAM_ANGEL_ONE),
    ch('ch_f1', 107, '[UK] Sky Sports F1 4K HDR 50fps', 'Sports', STREAM_TEARS_OF_STEEL, true),
    ch('ch_dazn', 108, 'RAW: DAZN Combat HD', 'Sports', STREAM_APPLE_BIPBOP),
    ch('ch_skynews', 201, '[UK] Sky News FHD', 'News', STREAM_APPLE_BIPBOP, true),
    ch('ch_bbc', 202, 'UK: BBC World News HD', 'News', STREAM_BIG_BUCK_BUNNY),
    ch('ch_bloomberg', 203, 'US| Bloomberg TV 4K', 'News', STREAM_TEARS_OF_STEEL),
    ch('ch_euronews', 204, 'EU| Euronews Live HD', 'News', STREAM_ANGEL_ONE),
    ch('ch_hbo', 301, 'US| VIP: HBO Signature 4K HDR 5.1', 'Movies', STREAM_TEARS_OF_STEEL, true),
    ch('ch_cinema', 302, 'CA| Lumina Cinema Premiere 4K Atmos', 'Movies', STREAM_SINTEL_DASH),
    ch('ch_scifi', 303, 'US| SyFy Action FHD HEVC', 'Movies', STREAM_SYNTHETIC_MP4),
    ch('ch_natgeo', 401, 'VIP: National Geographic 4K HDR', 'Documentary', STREAM_BIG_BUCK_BUNNY, true),
    ch('ch_discovery', 402, 'US| Discovery Science FHD 60fps', 'Documentary', STREAM_ELEPHANTS_MP4),
    ch('ch_planet', 403, '[UK] Earth Horizon 4K AV1', 'Documentary', STREAM_ANGEL_ONE),
    ch('ch_fx', 501, 'US| FX Originals FHD 5.1', 'Entertainment', STREAM_TEARS_OF_STEEL),
    ch('ch_comedy', 502, 'US| Comedy Central HD', 'Entertainment', STREAM_APPLE_BIPBOP),
    ch('ch_anime', 503, 'JP| Anime Pulse 1080p 60fps', 'Entertainment', STREAM_BIG_BUCK_BUNNY),
    ch('ch_mtv', 601, 'VIP: Acoustic Sessions 4K 5.1', 'Music', STREAM_ANGEL_ONE),
    ch('ch_lofi', 602, 'RAW: Neon Beats Lounge HD', 'Music', STREAM_APPLE_BIPBOP)
  ];

  const templates: Record<string, Array<[string, string]>> = {
    'NBA Live': [
      ['NBA Tip-Off Live Studio', 'Pre-game matchups, injury reports, and starting five breakdowns.'],
      ['NBA Primetime Live Game', 'Live hardwood action in crisp 60fps with courtside commentary.'],
      ['NBA GameTime & Post-Game', 'Instant highlights, box score analysis, and locker room interviews.'],
      ['Inside the NBA Live', 'Hall of Fame analysts break down tonight’s biggest dunks and clutch plays.']
    ],
    Sports: [
      ['Pre-Game Tactical Breakdown', 'Studio analysts preview matchups, lineups, and tactical battles.'],
      ['Championship Live Matchday', 'Live stadium broadcast with multi-angle 4K telemetry and commentary.'],
      ['Post-Match Press & Highlights', 'Immediate reactions from coaches, players, and highlight reels.'],
      ['Trackside Telemetry Special', 'Deep dive into aerodynamics, pit strategy, and sector splits.']
    ],
    News: [
      ['Global Morning Briefing', 'Live reports from bureaus across London, New York, and Tokyo.'],
      ['Markets & Tech Live', 'Real-time equity tracking, semiconductor updates, and central bank watch.'],
      ['World Tonight Special Report', 'In-depth investigative reporting on international affairs.'],
      ['Prime Debate & Analysis', 'Policy experts examine the top headlines of the day.']
    ],
    Movies: [
      ["Tears of Steel (Director's Cut)", 'Warriors and scientists battle to rescue a futuristic Amsterdam.'],
      ["Sintel: The Dragon's Quest", 'A lone traveler crosses dangerous realms searching for her companion.'],
      ['Midnight Sci-Fi Showcase', 'Feature presentation mastered in HDR with spatial 5.1 surround sound.'],
      ['Behind the Frame: Cinematography', 'How anamorphic lenses shaped modern sci-fi cinema.']
    ],
    Documentary: [
      ['Deep Ocean Bioluminescence', 'Submersibles explore hydrothermal vents beneath the Pacific.'],
      ['Wild Horizons: Alpine Peaks', 'Following snow leopards and golden eagles across high ridges.'],
      ['Orbital Engineering', 'Inside next-generation reusable rockets and deep-space telescopes.'],
      ['Ancient Megastructures', 'LiDAR scans uncover hidden cities beneath dense rainforest canopies.']
    ],
    Entertainment: [
      ['The Late Studio Session', 'Live interviews, sketch comedy, and musical guests.'],
      ['Neon Drift: Episode 4', 'A courier uncovers a syndicate conspiracy across rain-soaked skyscrapers.'],
      ['Stand-Up Underground', 'Uncut sets from rising international comedy headliners.'],
      ['Culinary Night Markets', 'Exploring street food traditions from Osaka to Mexico City.']
    ],
    Music: [
      ['Unplugged in Reykjavik', 'Intimate acoustic live concert recorded in 4K with spatial audio.'],
      ['Synthwave Sunset Mix', 'Curated electronic visuals and analog synth performances.'],
      ['Jazz at Blue Note', 'Classic quartet improvisations captured live on stage.']
    ]
  };

  const d = new Date(nowMs);
  d.setMinutes(d.getMinutes() >= 30 ? 30 : 0, 0, 0);
  const anchorStart = d.getTime() - 60 * 60_000;
  const durationsMin = [45, 60, 45, 90, 60, 60];
  const programs: EpgProgram[] = [];

  channels.forEach((channel, chIdx) => {
    const groupTemplates = templates[channel.groupTitle] || templates.Entertainment;
    let cursor = anchorStart + ((chIdx % 3) * 15 - 15) * 60_000;
    for (let slot = 0; slot < 7; slot++) {
      const dur = durationsMin[(chIdx + slot) % durationsMin.length];
      const end = cursor + dur * 60_000;
      const [title, description] = groupTemplates[(chIdx + slot) % groupTemplates.length];
      programs.push({
        id: `${channel.id}_epg_${slot}`,
        epgChannelId: channel.epgChannelId,
        title,
        description,
        startTimeEpochMs: cursor,
        endTimeEpochMs: end,
        category: channel.groupTitle
      });
      cursor = end;
    }
  });

  const vodItems: VodItem[] = [
    {
      id: 'vod_tears_of_steel',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Tears of Steel',
      type: 'movie',
      genre: 'Sci-Fi',
      year: 2024,
      rating: '8.4',
      durationLabel: '1h 42m',
      durationMs: 6_120_000,
      synopsis:
        'In a dystopian near-future Amsterdam, resistance engineers confront an AI uprising to rewrite a broken past.',
      posterUrl: '',
      streamUrl: STREAM_TEARS_OF_STEEL,
      addedEpochMs: nowMs - 86_400_000,
      resumePositionMs: 2_450_000,
      accentColorHex: '#1D4ED8'
    },
    {
      id: 'vod_big_buck_bunny',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Big Buck Bunny',
      type: 'movie',
      genre: 'Animation',
      year: 2025,
      rating: '8.1',
      durationLabel: '1h 18m',
      durationMs: 4_680_000,
      synopsis: 'A gentle giant of the forest is pushed to his limit when mischievous rodents disrupt his meadow.',
      posterUrl: '',
      streamUrl: STREAM_BIG_BUCK_BUNNY,
      addedEpochMs: nowMs - 2 * 86_400_000,
      resumePositionMs: 1_120_000,
      accentColorHex: '#047857'
    },
    {
      id: 'vod_angel_one',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Angel One Chronicles',
      type: 'series',
      genre: 'Sci-Fi',
      year: 2026,
      rating: '8.9',
      durationLabel: '3 Seasons',
      durationMs: 3_240_000,
      synopsis: 'A deep-space diplomatic vessel navigates uncharted sectors where political intrigue collides with alien anomalies.',
      posterUrl: '',
      streamUrl: STREAM_ANGEL_ONE,
      addedEpochMs: nowMs - 3_600_000,
      resumePositionMs: 980_000,
      accentColorHex: '#6D28D9',
      seasons: buildDemoSeasons('vod_angel_one', 'Angel One Chronicles', 3, [STREAM_ANGEL_ONE, STREAM_TEARS_OF_STEEL, STREAM_APPLE_BIPBOP], nowMs)
    },
    {
      id: 'vod_sintel',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Sintel: Path of Ember',
      type: 'movie',
      genre: 'Action',
      year: 2025,
      rating: '8.6',
      durationLabel: '1h 54m',
      durationMs: 6_840_000,
      synopsis: 'Armed with a weathered staff, a traveler braves frozen peaks and ruins in pursuit of a stolen dragon.',
      posterUrl: '',
      streamUrl: STREAM_SINTEL_DASH,
      addedEpochMs: nowMs - 3 * 86_400_000,
      resumePositionMs: 0,
      accentColorHex: '#B45309'
    },
    {
      id: 'vod_velocity',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Velocity Drift',
      type: 'movie',
      genre: 'Action',
      year: 2025,
      rating: '7.9',
      durationLabel: '1h 48m',
      durationMs: 6_480_000,
      synopsis: 'Underground night racers in Tokyo face off in an all-or-nothing mountain pass tournament.',
      posterUrl: '',
      streamUrl: STREAM_SYNTHETIC_MP4,
      addedEpochMs: nowMs - 4 * 86_400_000,
      resumePositionMs: 0,
      accentColorHex: '#BE123C'
    },
    {
      id: 'vod_clockwork',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Clockwork Metropolis',
      type: 'movie',
      genre: 'Documentary',
      year: 2024,
      rating: '8.2',
      durationLabel: '1h 32m',
      durationMs: 5_520_000,
      synopsis: 'Inside the surreal mechanical architecture and visionary soundscapes that inspired modern industrial cinema.',
      posterUrl: '',
      streamUrl: STREAM_ELEPHANTS_MP4,
      addedEpochMs: nowMs - 5 * 86_400_000,
      resumePositionMs: 0,
      accentColorHex: '#0F766E'
    },
    {
      id: 'vod_signal_horizon',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Signal & Horizon',
      type: 'movie',
      genre: 'Documentary',
      year: 2026,
      rating: '8.7',
      durationLabel: '1h 25m',
      durationMs: 5_100_000,
      synopsis: 'How ultra-low-latency broadcast networks bring live global events to living rooms in milliseconds.',
      posterUrl: '',
      streamUrl: STREAM_APPLE_BIPBOP,
      addedEpochMs: nowMs - 7_200_000,
      resumePositionMs: 0,
      accentColorHex: '#0369A1'
    },
    {
      id: 'vod_neon_protocol',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Neon Protocol',
      type: 'series',
      genre: 'Action',
      year: 2026,
      rating: '9.1',
      durationLabel: '2 Seasons',
      durationMs: 3_000_000,
      synopsis: 'An ex-cryptographer races across Europe to stop an encrypted satellite network from falling into rogue hands.',
      posterUrl: '',
      streamUrl: STREAM_TEARS_OF_STEEL,
      addedEpochMs: nowMs - 12 * 3_600_000,
      resumePositionMs: 600_000,
      accentColorHex: '#4338CA',
      seasons: buildDemoSeasons('vod_neon_protocol', 'Neon Protocol', 2, [STREAM_TEARS_OF_STEEL, STREAM_SYNTHETIC_MP4], nowMs)
    },
    {
      id: 'vod_arctic_pulse',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Arctic Pulse',
      type: 'series',
      genre: 'Documentary',
      year: 2025,
      rating: '8.8',
      durationLabel: '1 Season',
      durationMs: 2_880_000,
      synopsis: 'A year-long expedition following polar researchers and wildlife along the shifting ice shelves of Svalbard.',
      posterUrl: '',
      streamUrl: STREAM_BIG_BUCK_BUNNY,
      addedEpochMs: nowMs - 2 * 86_400_000,
      resumePositionMs: 0,
      accentColorHex: '#0284C7',
      seasons: buildDemoSeasons('vod_arctic_pulse', 'Arctic Pulse', 1, [STREAM_BIG_BUCK_BUNNY, STREAM_ELEPHANTS_MP4], nowMs)
    },
    {
      id: 'vod_quantum_echo',
      playlistId: DEMO_PLAYLIST_ID,
      title: 'Quantum Echo',
      type: 'series',
      genre: 'Sci-Fi',
      year: 2026,
      rating: '8.5',
      durationLabel: '4 Seasons',
      durationMs: 3_120_000,
      synopsis: 'Every 72 hours, a research station receives radio transmissions from an alternate timeline.',
      posterUrl: '',
      streamUrl: STREAM_APPLE_BIPBOP,
      addedEpochMs: nowMs - 6 * 86_400_000,
      resumePositionMs: 0,
      accentColorHex: '#7C3AED',
      seasons: buildDemoSeasons('vod_quantum_echo', 'Quantum Echo', 4, [STREAM_APPLE_BIPBOP, STREAM_ANGEL_ONE, STREAM_BIG_BUCK_BUNNY], nowMs)
    }
  ];

  const playlist: PlaylistSource = {
    id: DEMO_PLAYLIST_ID,
    name: 'Lumina Demo Showcase',
    type: 'demo',
    sourceUrl: 'demo://luminatv.showcase',
    epgUrl: '',
    serverUrl: '',
    username: '',
    password: '',
    channelCount: channels.length,
    vodCount: vodItems.length,
    lastSyncedEpochMs: nowMs
  };

  return { playlist, channels, programs, vodItems };
}
