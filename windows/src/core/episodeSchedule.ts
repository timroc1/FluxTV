import { formatEpisodeDuration, padTwo } from './seriesParser';
import { VodEpisode, VodSeason } from './types';

export interface TvmazeScheduledEpisode {
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  synopsis: string;
  durationLabel: string;
  durationMs: number;
  thumbnailUrl: string;
  releaseDate?: string;
  releaseTime?: string;
  releaseEpochMs?: number;
}

export interface TvmazeShowSchedule {
  showName: string;
  status?: string;
  scheduleSummary?: string;
  episodes: TvmazeScheduledEpisode[];
}

export function cleanSeriesTitleForLookup(rawTitle: string): string {
  let cleaned = rawTitle.trim();
  // Strip common IPTV country / VIP / quality prefixes
  cleaned = cleaned.replace(/^(?:\[[A-Za-z0-9+\s-]{2,12}\]|[A-Za-z]{2,4}\s*[:|/-]|VIP\s*[:|/-]|RAW\s*[:|/-])\s*/i, '');
  cleaned = cleaned.replace(/^(?:\[[A-Za-z0-9+\s-]{2,12}\]|[A-Za-z]{2,4}\s*[:|/-])\s*/i, '');
  // Strip trailing year or quality tags in brackets/parens
  cleaned = cleaned.replace(/\s*(?:\(\d{4}\)|\[\d{4}\]|\[(?:4K|FHD|HD|UHD|HEVC|SD)\])\s*$/gi, '');
  cleaned = cleaned.replace(/\s*\(\d{4}\)\s*$/g, '');
  return cleaned.replace(/\s+/g, ' ').trim();
}

export function parseEpisodeReleaseEpochMs(
  airstamp?: string,
  releaseDate?: string,
  releaseTime?: string
): number | undefined {
  const cleanStamp = (airstamp || '').trim();
  if (cleanStamp) {
    const parsedStamp = Date.parse(cleanStamp);
    if (Number.isFinite(parsedStamp)) return parsedStamp;
  }

  const cleanDate = (releaseDate || '').trim();
  if (!cleanDate) return undefined;

  const ymdMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(cleanDate);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]) - 1;
    const day = Number(ymdMatch[3]);
    const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec((releaseTime || '').trim());
    if (timeMatch) {
      const hour = Number(timeMatch[1]);
      const minute = Number(timeMatch[2]);
      const second = timeMatch[3] ? Number(timeMatch[3]) : 0;
      const dt = new Date(year, month, day, hour, minute, second, 0);
      return Number.isFinite(dt.getTime()) ? dt.getTime() : undefined;
    }
    const dt = new Date(year, month, day, 0, 0, 0, 0);
    return Number.isFinite(dt.getTime()) ? dt.getTime() : undefined;
  }

  const fallback = Date.parse(cleanDate);
  return Number.isFinite(fallback) ? fallback : undefined;
}

export function formatEpisodeReleaseDateTime(
  ep: Pick<VodEpisode, 'releaseEpochMs' | 'releaseDate' | 'releaseTime' | 'isUpcoming'>,
  nowMs = Date.now()
): { dateTimeLabel: string | null; countdownLabel: string | null; isFuture: boolean } {
  const epochMs = ep.releaseEpochMs ?? parseEpisodeReleaseEpochMs(undefined, ep.releaseDate, ep.releaseTime);
  const isFuture = Boolean(ep.isUpcoming) || (epochMs !== undefined && epochMs > nowMs);

  let dateTimeLabel: string | null = null;
  if (epochMs !== undefined) {
    const d = new Date(epochMs);
    const hasTime = Boolean((ep.releaseTime || '').trim()) || d.getHours() !== 0 || d.getMinutes() !== 0;
    try {
      dateTimeLabel = new Intl.DateTimeFormat(
        undefined,
        hasTime
          ? {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit'
            }
          : {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            }
      ).format(d);
    } catch {
      dateTimeLabel = ep.releaseDate ? `${ep.releaseDate}${ep.releaseTime ? ` ${ep.releaseTime}` : ''}` : null;
    }
  } else if (ep.releaseDate) {
    dateTimeLabel = ep.releaseTime ? `${ep.releaseDate} • ${ep.releaseTime}` : ep.releaseDate;
  }

  let countdownLabel: string | null = null;
  if (isFuture && epochMs !== undefined && epochMs > nowMs) {
    const diffMs = epochMs - nowMs;
    const totalMinutes = Math.max(1, Math.round(diffMs / 60_000));
    if (totalMinutes < 60) {
      countdownLabel = `Airs in ${totalMinutes}m`;
    } else {
      const totalHours = Math.floor(totalMinutes / 60);
      const remMins = totalMinutes % 60;
      if (totalHours < 24) {
        countdownLabel = remMins > 0 ? `Airs in ${totalHours}h ${remMins}m` : `Airs in ${totalHours}h`;
      } else {
        const days = Math.floor(totalHours / 24);
        const remHours = totalHours % 24;
        if (days <= 7) {
          countdownLabel = remHours > 0 ? `Airs in ${days}d ${remHours}h` : `Airs in ${days}d`;
        } else {
          countdownLabel = `Airs in ${days} days`;
        }
      }
    }
  }

  return { dateTimeLabel, countdownLabel, isFuture };
}

function formatTime12h(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return hhmm.trim();
  const h24 = Number(m[1]);
  const min = m[2];
  if (!Number.isFinite(h24) || h24 < 0 || h24 > 23) return hhmm.trim();
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${min} ${suffix}`;
}

function stripHtmlTags(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseTvmazeShowResponse(rawJson: string): TvmazeShowSchedule | null {
  try {
    const parsed = JSON.parse(rawJson) as {
      name?: string;
      status?: string;
      schedule?: { time?: string; days?: string[] };
      _embedded?: { episodes?: Array<Record<string, unknown>> };
    };
    if (!parsed || typeof parsed !== 'object' || !parsed.name) return null;

    const days = Array.isArray(parsed.schedule?.days) ? parsed.schedule!.days!.filter(Boolean) : [];
    const timeStr = (parsed.schedule?.time || '').trim();
    let scheduleSummary: string | undefined;
    if (days.length > 0 && timeStr) {
      scheduleSummary = `${days.map((d) => `${d}s`).join(', ')} at ${formatTime12h(timeStr)}`;
    } else if (days.length > 0) {
      scheduleSummary = days.map((d) => `${d}s`).join(', ');
    } else if (timeStr) {
      scheduleSummary = formatTime12h(timeStr);
    }

    const rawEpisodes = Array.isArray(parsed._embedded?.episodes) ? parsed._embedded!.episodes! : [];
    const episodes: TvmazeScheduledEpisode[] = [];
    for (const ep of rawEpisodes) {
      if (!ep || typeof ep !== 'object') continue;
      const seasonNumber = Number(ep.season);
      const episodeNumber = Number(ep.number);
      if (!Number.isFinite(seasonNumber) || seasonNumber <= 0 || !Number.isFinite(episodeNumber) || episodeNumber <= 0) {
        continue;
      }
      const releaseDate = typeof ep.airdate === 'string' && ep.airdate.trim() ? ep.airdate.trim() : undefined;
      const releaseTime = typeof ep.airtime === 'string' && ep.airtime.trim() ? ep.airtime.trim() : undefined;
      const airstamp = typeof ep.airstamp === 'string' && ep.airstamp.trim() ? ep.airstamp.trim() : undefined;
      const releaseEpochMs = parseEpisodeReleaseEpochMs(airstamp, releaseDate, releaseTime);
      const runtimeMin = Number(ep.runtime);
      const durationMs = Number.isFinite(runtimeMin) && runtimeMin > 0 ? runtimeMin * 60_000 : 2_700_000;
      const durationLabel =
        Number.isFinite(runtimeMin) && runtimeMin > 0 ? formatEpisodeDuration(runtimeMin * 60) : '45m';
      const imgObj = ep.image && typeof ep.image === 'object' ? (ep.image as Record<string, unknown>) : undefined;
      const thumbnailUrl = String(imgObj?.medium || imgObj?.original || '').trim();

      episodes.push({
        seasonNumber,
        episodeNumber,
        title: String(ep.name || `Episode ${episodeNumber}`).trim() || `Episode ${episodeNumber}`,
        synopsis: stripHtmlTags(ep.summary),
        durationLabel,
        durationMs,
        thumbnailUrl,
        releaseDate,
        releaseTime,
        releaseEpochMs
      });
    }

    return {
      showName: String(parsed.name),
      status: typeof parsed.status === 'string' ? parsed.status : undefined,
      scheduleSummary,
      episodes
    };
  } catch {
    return null;
  }
}

export function mergeSeasonsWithSchedule(
  baseSeasons: VodSeason[],
  schedule: TvmazeShowSchedule | null,
  seriesId: string,
  nowMs = Date.now()
): { seasons: VodSeason[]; upcomingEpisodes: VodEpisode[] } {
  const seasonMap = new Map<number, { meta: Omit<VodSeason, 'episodes'>; episodes: VodEpisode[] }>();

  for (const s of baseSeasons) {
    seasonMap.set(s.seasonNumber, {
      meta: {
        seasonNumber: s.seasonNumber,
        name: s.name,
        overview: s.overview,
        posterUrl: s.posterUrl
      },
      episodes: s.episodes.map((ep) => ({ ...ep }))
    });
  }

  if (schedule) {
    const byKey = new Map<string, TvmazeScheduledEpisode>();
    for (const schedEp of schedule.episodes) {
      byKey.set(`${schedEp.seasonNumber}:${schedEp.episodeNumber}`, schedEp);
    }

    const existingKeys = new Set<string>();
    for (const entry of seasonMap.values()) {
      for (let i = 0; i < entry.episodes.length; i += 1) {
        const ep = entry.episodes[i];
        const key = `${ep.seasonNumber}:${ep.episodeNumber}`;
        existingKeys.add(key);
        const match = byKey.get(key);
        if (match) {
          entry.episodes[i] = {
            ...ep,
            releaseDate: ep.releaseDate || match.releaseDate,
            releaseTime: ep.releaseTime || match.releaseTime,
            releaseEpochMs: ep.releaseEpochMs ?? match.releaseEpochMs,
            synopsis: ep.synopsis || match.synopsis,
            thumbnailUrl: ep.thumbnailUrl || match.thumbnailUrl
          };
        }
      }
    }

    for (const schedEp of schedule.episodes) {
      const isFuture = schedEp.releaseEpochMs !== undefined && schedEp.releaseEpochMs > nowMs;
      if (!isFuture) continue;
      const key = `${schedEp.seasonNumber}:${schedEp.episodeNumber}`;
      if (existingKeys.has(key)) continue;

      let bucket = seasonMap.get(schedEp.seasonNumber);
      if (!bucket) {
        bucket = {
          meta: {
            seasonNumber: schedEp.seasonNumber,
            name: `Season ${schedEp.seasonNumber}`
          },
          episodes: []
        };
        seasonMap.set(schedEp.seasonNumber, bucket);
      }

      bucket.episodes.push({
        id: `${seriesId}_upcoming_s${padTwo(schedEp.seasonNumber)}e${padTwo(schedEp.episodeNumber)}`,
        episodeNumber: schedEp.episodeNumber,
        seasonNumber: schedEp.seasonNumber,
        title: schedEp.title,
        synopsis: schedEp.synopsis,
        durationLabel: schedEp.durationLabel,
        durationMs: schedEp.durationMs,
        thumbnailUrl: schedEp.thumbnailUrl,
        streamUrl: '',
        releaseDate: schedEp.releaseDate,
        releaseTime: schedEp.releaseTime,
        releaseEpochMs: schedEp.releaseEpochMs,
        isUpcoming: true
      });
    }
  }

  const upcomingEpisodes: VodEpisode[] = [];
  const seasons: VodSeason[] = Array.from(seasonMap.values())
    .sort((a, b) => a.meta.seasonNumber - b.meta.seasonNumber)
    .map((entry) => {
      const sorted = [...entry.episodes].sort((a, b) => a.episodeNumber - b.episodeNumber);
      for (const ep of sorted) {
        if (ep.isUpcoming || (ep.releaseEpochMs !== undefined && ep.releaseEpochMs > nowMs)) {
          upcomingEpisodes.push(ep);
        }
      }
      return {
        ...entry.meta,
        episodes: sorted
      };
    });

  upcomingEpisodes.sort(
    (a, b) => (a.releaseEpochMs ?? Number.MAX_SAFE_INTEGER) - (b.releaseEpochMs ?? Number.MAX_SAFE_INTEGER)
  );

  return { seasons, upcomingEpisodes };
}

export async function fetchTvmazeSeriesSchedule(seriesTitle: string): Promise<TvmazeShowSchedule | null> {
  const clean = cleanSeriesTitleForLookup(seriesTitle);
  if (!clean) return null;
  const url = `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(clean)}&embed=episodes`;
  try {
    let raw: string;
    if (typeof window !== 'undefined' && window.luminaBridge?.fetchRemoteText) {
      raw = await window.luminaBridge.fetchRemoteText(url);
    } else {
      const res = await fetch(url);
      if (!res.ok) return null;
      raw = await res.text();
    }
    return parseTvmazeShowResponse(raw);
  } catch {
    return null;
  }
}
