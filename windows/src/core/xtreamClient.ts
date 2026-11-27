import { parseEpisodeReleaseEpochMs } from './episodeSchedule';
import { formatEpisodeDuration } from './seriesParser';
import { Channel, PlaylistSource, VodEpisode, VodItem, VodSeason } from './types';

export const XtreamUrlBuilder = {
  normalizeBaseUrl(serverUrl: string): string {
    const trimmed = serverUrl.trim().replace(/\/+$/, '');
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return `${trimmed}/`;
    return `http://${trimmed}/`;
  },

  liveStreamUrl(serverUrl: string, username: string, password: string, streamId: string, ext = 'm3u8'): string {
    const base = this.normalizeBaseUrl(serverUrl);
    return `${base}live/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${encodeURIComponent(streamId)}.${ext}`;
  },

  vodStreamUrl(serverUrl: string, username: string, password: string, streamId: string, ext = 'mp4'): string {
    const base = this.normalizeBaseUrl(serverUrl);
    const cleanExt = ext.trim().replace(/^\./, '') || 'mp4';
    return `${base}movie/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${encodeURIComponent(streamId)}.${cleanExt}`;
  },

  seriesStreamUrl(serverUrl: string, username: string, password: string, episodeId: string, ext = 'mp4'): string {
    const base = this.normalizeBaseUrl(serverUrl);
    const cleanExt = ext.trim().replace(/^\./, '') || 'mp4';
    return `${base}series/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${encodeURIComponent(episodeId)}.${cleanExt}`;
  },

  xmltvUrl(serverUrl: string, username: string, password: string): string {
    const base = this.normalizeBaseUrl(serverUrl);
    return `${base}xmltv.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
  }
};

export interface XtreamSeriesDetails {
  seasons: VodSeason[];
  upcomingEpisodes?: VodEpisode[];
  synopsis?: string;
  cast?: string;
  director?: string;
  backdropUrl?: string;
  status?: string;
  scheduleSummary?: string;
}

export function extractXtreamSeriesId(vod: VodItem): string | null {
  if (vod.seriesId && vod.seriesId.trim()) return vod.seriesId.trim();
  const match = /_ser_([^_]+)$/.exec(vod.id);
  return match ? match[1] : null;
}

function parseDurationSeconds(info: Record<string, unknown> | undefined): number {
  if (!info) return 0;
  const rawSecs = Number(info.duration_secs);
  if (Number.isFinite(rawSecs) && rawSecs > 0) return rawSecs;

  const rawText = String(info.duration || '').trim();
  if (!rawText) return 0;
  const hms = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(rawText);
  if (hms) {
    const a = Number(hms[1]);
    const b = Number(hms[2]);
    const c = hms[3] !== undefined ? Number(hms[3]) : null;
    if (c !== null) return a * 3600 + b * 60 + c;
    return a * 60 + b;
  }
  const minMatch = /(\d+)\s*m(?:in)?/i.exec(rawText);
  if (minMatch) return Number(minMatch[1]) * 60;
  return 0;
}

export function parseXtreamSeriesInfo(
  rawJson: string,
  vod: VodItem,
  serverUrl: string,
  username: string,
  password: string
): XtreamSeriesDetails {
  const parsed = JSON.parse(rawJson) as {
    info?: Record<string, unknown>;
    seasons?: Array<Record<string, unknown>>;
    episodes?: Record<string, Array<Record<string, unknown>>> | Array<Array<Record<string, unknown>>>;
  };

  const infoObj = parsed.info && typeof parsed.info === 'object' ? parsed.info : undefined;
  const rawBackdrop = infoObj?.backdrop_path;
  const backdropUrl = Array.isArray(rawBackdrop)
    ? String(rawBackdrop[0] || '')
    : typeof rawBackdrop === 'string'
      ? rawBackdrop
      : '';

  const seasonMetaMap = new Map<number, { name: string; overview?: string; cover?: string }>();
  if (Array.isArray(parsed.seasons)) {
    for (const s of parsed.seasons) {
      const sNum = Number.parseInt(String(s.season_number ?? ''), 10);
      if (!Number.isFinite(sNum)) continue;
      seasonMetaMap.set(sNum, {
        name: String(s.name || `Season ${sNum}`).trim() || `Season ${sNum}`,
        overview: String(s.overview || '').trim() || undefined,
        cover: String(s.cover_big || s.cover || '').trim() || undefined
      });
    }
  }

  const seasonEpisodes = new Map<number, VodEpisode[]>();
  const addEpisodesBatch = (seasonHint: number, list: unknown) => {
    if (!Array.isArray(list)) return;
    list.forEach((rawEp, idx) => {
      if (!rawEp || typeof rawEp !== 'object') return;
      const ep = rawEp as Record<string, unknown>;
      const rawId = String(ep.id ?? '').trim();
      if (!rawId) return;

      const epSeasonParsed = Number.parseInt(String(ep.season ?? ''), 10);
      const seasonNumber = Number.isFinite(epSeasonParsed) && epSeasonParsed > 0 ? epSeasonParsed : seasonHint;
      const epNumParsed = Number.parseInt(String(ep.episode_num ?? ''), 10);
      const episodeNumber = Number.isFinite(epNumParsed) && epNumParsed > 0 ? epNumParsed : idx + 1;

      const epInfo = ep.info && typeof ep.info === 'object' ? (ep.info as Record<string, unknown>) : undefined;
      const durSecs = parseDurationSeconds(epInfo);
      const durationMs = durSecs > 0 ? durSecs * 1000 : 2_700_000;
      const durationLabel = durSecs > 0 ? formatEpisodeDuration(durSecs) : '45m';
      const ext = String(ep.container_extension || 'mp4');
      const seasonMeta = seasonMetaMap.get(seasonNumber);

      const releaseDate =
        String(epInfo?.releasedate || epInfo?.air_date || epInfo?.release_date || '').trim() || undefined;
      const releaseTime = String(epInfo?.airtime || epInfo?.air_time || '').trim() || undefined;
      const airstamp = String(epInfo?.airstamp || '').trim() || undefined;
      const releaseEpochMs = parseEpisodeReleaseEpochMs(airstamp, releaseDate, releaseTime);

      const episode: VodEpisode = {
        id: `${vod.id}_ep_${rawId}`,
        episodeNumber,
        seasonNumber,
        title: String(ep.title || `Episode ${episodeNumber}`).trim() || `Episode ${episodeNumber}`,
        synopsis: String(epInfo?.plot || epInfo?.overview || '').trim(),
        durationLabel,
        durationMs,
        thumbnailUrl: String(epInfo?.movie_image || epInfo?.cover_big || seasonMeta?.cover || vod.posterUrl || ''),
        streamUrl: XtreamUrlBuilder.seriesStreamUrl(serverUrl, username, password, rawId, ext),
        rating: epInfo?.rating ? String(epInfo.rating) : undefined,
        releaseDate,
        releaseTime,
        releaseEpochMs
      };

      const existing = seasonEpisodes.get(seasonNumber) || [];
      existing.push(episode);
      seasonEpisodes.set(seasonNumber, existing);
    });
  };

  if (Array.isArray(parsed.episodes)) {
    parsed.episodes.forEach((group, idx) => addEpisodesBatch(idx + 1, group));
  } else if (parsed.episodes && typeof parsed.episodes === 'object') {
    for (const [key, group] of Object.entries(parsed.episodes)) {
      const hint = Number.parseInt(key, 10);
      addEpisodesBatch(Number.isFinite(hint) && hint > 0 ? hint : 1, group);
    }
  }

  const seasons: VodSeason[] = Array.from(seasonEpisodes.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([seasonNumber, eps]) => {
      const meta = seasonMetaMap.get(seasonNumber);
      return {
        seasonNumber,
        name: meta?.name || `Season ${seasonNumber}`,
        overview: meta?.overview,
        posterUrl: meta?.cover || vod.posterUrl || undefined,
        episodes: [...eps].sort((a, b) => a.episodeNumber - b.episodeNumber)
      };
    });

  return {
    seasons,
    synopsis: infoObj?.plot ? String(infoObj.plot).trim() || undefined : undefined,
    cast: infoObj?.cast ? String(infoObj.cast).trim() || undefined : undefined,
    director: infoObj?.director ? String(infoObj.director).trim() || undefined : undefined,
    backdropUrl: backdropUrl || undefined
  };
}

export async function fetchXtreamSeriesInfo(vod: VodItem, playlist: PlaylistSource): Promise<XtreamSeriesDetails> {
  const seriesId = extractXtreamSeriesId(vod);
  if (!seriesId) {
    throw new Error('Missing series identifier for this title.');
  }
  if (!playlist.serverUrl || !playlist.username || !playlist.password) {
    throw new Error('Missing Xtream credentials for this playlist.');
  }
  const base = XtreamUrlBuilder.normalizeBaseUrl(playlist.serverUrl);
  const url = `${base}player_api.php?username=${encodeURIComponent(playlist.username)}&password=${encodeURIComponent(
    playlist.password
  )}&action=get_series_info&series_id=${encodeURIComponent(seriesId)}`;
  const raw = await fetchTextAdaptive(url);
  return parseXtreamSeriesInfo(raw, vod, base, playlist.username, playlist.password);
}

export async function fetchTextAdaptive(url: string): Promise<string> {
  if (window.luminaBridge?.fetchRemoteText) {
    return window.luminaBridge.fetchRemoteText(url);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function fetchXtreamBundle(
  playlistId: string,
  serverUrl: string,
  username: string,
  password: string
): Promise<{ channels: Channel[]; vodItems: VodItem[]; xmltvUrl: string }> {
  const base = XtreamUrlBuilder.normalizeBaseUrl(serverUrl);
  const apiUrl = (action?: string) =>
    `${base}player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}${
      action ? `&action=${action}` : ''
    }`;

  const authRaw = await fetchTextAdaptive(apiUrl());
  const auth = JSON.parse(authRaw) as { user_info?: { auth?: number | string; status?: string } };
  if (auth.user_info && String(auth.user_info.auth) === '0') {
    throw new Error(`Xtream auth failed (${auth.user_info.status || 'invalid credentials'})`);
  }

  const [liveCatsRaw, liveStreamsRaw, vodCatsRaw, vodStreamsRaw, seriesCatsRaw, seriesRaw] = await Promise.all([
    fetchTextAdaptive(apiUrl('get_live_categories')).catch(() => '[]'),
    fetchTextAdaptive(apiUrl('get_live_streams')),
    fetchTextAdaptive(apiUrl('get_vod_categories')).catch(() => '[]'),
    fetchTextAdaptive(apiUrl('get_vod_streams')).catch(() => '[]'),
    fetchTextAdaptive(apiUrl('get_series_categories')).catch(() => '[]'),
    fetchTextAdaptive(apiUrl('get_series')).catch(() => '[]')
  ]);

  const toCategoryMap = (raw: string) => {
    const map = new Map<string, string>();
    const list = JSON.parse(raw) as Array<{ category_id?: string | number; category_name?: string }>;
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item.category_id !== undefined) {
          map.set(String(item.category_id), String(item.category_name || 'General'));
        }
      }
    }
    return map;
  };

  const liveCats = toCategoryMap(liveCatsRaw);
  const vodCats = toCategoryMap(vodCatsRaw);
  const seriesCats = toCategoryMap(seriesCatsRaw);

  const rawLive = JSON.parse(liveStreamsRaw) as Array<Record<string, unknown>>;
  const channels: Channel[] = (Array.isArray(rawLive) ? rawLive : []).map((dto, idx) => {
    const streamId = String(dto.stream_id ?? idx + 1);
    const chId = `${playlistId}_ch_${streamId}`;
    const num = Number.parseInt(String(dto.num ?? ''), 10);
    return {
      id: chId,
      playlistId,
      number: Number.isFinite(num) ? num : idx + 1,
      rawName: String(dto.name || `Channel ${idx + 1}`),
      groupTitle: liveCats.get(String(dto.category_id ?? '')) || 'General',
      streamUrl: XtreamUrlBuilder.liveStreamUrl(base, username, password, streamId),
      logoUrl: String(dto.stream_icon || ''),
      epgChannelId: String(dto.epg_channel_id || '') || chId,
      isFavorite: false,
      isHidden: false
    };
  });

  const nowMs = Date.now();
  const rawVod = JSON.parse(vodStreamsRaw) as Array<Record<string, unknown>>;
  const movies: VodItem[] = (Array.isArray(rawVod) ? rawVod : []).map((dto, idx) => {
    const streamId = String(dto.stream_id ?? idx + 1);
    const genre = vodCats.get(String(dto.category_id ?? '')) || 'Movies';
    const addedSec = Number.parseInt(String(dto.added ?? ''), 10);
    return {
      id: `${playlistId}_mov_${streamId}`,
      playlistId,
      title: String(dto.name || `Movie ${idx + 1}`),
      type: 'movie',
      genre,
      year: 2025,
      rating: String(dto.rating || '7.6'),
      durationLabel: 'Movie',
      durationMs: 5_400_000,
      synopsis: `Xtream VOD movie (${genre}).`,
      posterUrl: String(dto.stream_icon || ''),
      streamUrl: XtreamUrlBuilder.vodStreamUrl(
        base,
        username,
        password,
        streamId,
        String(dto.container_extension || 'mp4')
      ),
      addedEpochMs: Number.isFinite(addedSec) ? addedSec * 1000 : nowMs,
      resumePositionMs: 0,
      accentColorHex: '#1E3A8A'
    };
  });

  const rawSeries = JSON.parse(seriesRaw) as Array<Record<string, unknown>>;
  const series: VodItem[] = (Array.isArray(rawSeries) ? rawSeries : []).map((dto, idx) => {
    const seriesId = String(dto.series_id ?? idx + 1);
    const genre = String(dto.genre || '') || seriesCats.get(String(dto.category_id ?? '')) || 'Series';
    const year = Number.parseInt(String(dto.releaseDate || '').slice(0, 4), 10);
    return {
      id: `${playlistId}_ser_${seriesId}`,
      seriesId,
      playlistId,
      title: String(dto.name || `Series ${idx + 1}`),
      type: 'series',
      genre,
      year: Number.isFinite(year) ? year : 2025,
      rating: String(dto.rating || '8.0'),
      durationLabel: 'Series',
      durationMs: 3_000_000,
      synopsis: String(dto.plot || `Xtream series (${genre}).`),
      posterUrl: String(dto.cover || ''),
      streamUrl: XtreamUrlBuilder.liveStreamUrl(base, username, password, seriesId, 'm3u8'),
      addedEpochMs: nowMs,
      resumePositionMs: 0,
      accentColorHex: '#4338CA'
    };
  });

  return {
    channels,
    vodItems: [...movies, ...series],
    xmltvUrl: XtreamUrlBuilder.xmltvUrl(base, username, password)
  };
}
