import { VodEpisode, VodItem, VodSeason } from './types';

export interface ParsedSeriesEpisodeTitle {
  seriesTitle: string;
  seasonNumber: number;
  episodeNumber: number;
  episodeTitle: string;
}

function cleanSeriesSegment(text: string): string {
  return text.replace(/^[\s\-:|–—]+|[\s\-:|–—]+$/g, '').trim();
}

export function padTwo(num: number): string {
  return String(Math.max(0, num)).padStart(2, '0');
}

export function formatEpisodeDuration(durationSecs: number): string {
  if (!Number.isFinite(durationSecs) || durationSecs <= 0) return '45m';
  const totalMin = Math.max(1, Math.round(durationSecs / 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${padTwo(m)}m` : `${totalMin}m`;
}

export function parseSeriesEpisodeTitle(rawTitle: string): ParsedSeriesEpisodeTitle | null {
  const input = rawTitle.trim();
  if (!input) return null;

  const patterns: RegExp[] = [
    /^(.*?)\bS(\d{1,2})\s*E(\d{1,3})\b(.*)$/i,
    /^(.*?)\b(\d{1,2})x(\d{1,3})\b(.*)$/i,
    /^(.*?)\bSeason\s+(\d{1,2})\s+Episode\s+(\d{1,3})\b(.*)$/i
  ];

  for (const regex of patterns) {
    const match = regex.exec(input);
    if (!match) continue;
    const seriesTitle = cleanSeriesSegment(match[1] || '');
    const seasonNumber = Number.parseInt(match[2], 10);
    const episodeNumber = Number.parseInt(match[3], 10);
    const episodeTitle = cleanSeriesSegment(match[4] || '');
    if (!seriesTitle || !Number.isFinite(seasonNumber) || !Number.isFinite(episodeNumber)) continue;
    return {
      seriesTitle,
      seasonNumber: Math.max(1, seasonNumber),
      episodeNumber: Math.max(1, episodeNumber),
      episodeTitle: episodeTitle || `Episode ${episodeNumber}`
    };
  }

  return null;
}

export function groupM3uSeriesItems(vodItems: VodItem[]): VodItem[] {
  const result: VodItem[] = [];
  const seriesBuckets = new Map<
    string,
    {
      base: VodItem;
      seriesTitle: string;
      seasons: Map<number, VodEpisode[]>;
    }
  >();

  for (const item of vodItems) {
    if (item.type !== 'series') {
      result.push(item);
      continue;
    }
    const parsed = parseSeriesEpisodeTitle(item.title);
    if (!parsed) {
      result.push(item);
      continue;
    }

    const key = `${item.playlistId}::${parsed.seriesTitle.toLowerCase()}`;
    let bucket = seriesBuckets.get(key);
    if (!bucket) {
      bucket = {
        base: item,
        seriesTitle: parsed.seriesTitle,
        seasons: new Map()
      };
      seriesBuckets.set(key, bucket);
      // Push placeholder slot to preserve order, replaced below once aggregated
      result.push({
        ...item,
        id: `${item.playlistId}_sergrp_${seriesBuckets.size}`,
        title: parsed.seriesTitle
      });
    }

    const ep: VodEpisode = {
      id: `${bucket.base.id}_s${padTwo(parsed.seasonNumber)}e${padTwo(parsed.episodeNumber)}_${item.id}`,
      episodeNumber: parsed.episodeNumber,
      seasonNumber: parsed.seasonNumber,
      title: parsed.episodeTitle,
      synopsis: item.synopsis,
      durationLabel: item.durationLabel === 'Series' ? '45m' : item.durationLabel,
      durationMs: item.durationMs > 0 ? item.durationMs : 2_700_000,
      thumbnailUrl: item.posterUrl,
      streamUrl: item.streamUrl
    };

    const list = bucket.seasons.get(parsed.seasonNumber) || [];
    list.push(ep);
    bucket.seasons.set(parsed.seasonNumber, list);
  }

  if (seriesBuckets.size === 0) return result;

  const groupedByTitleKey = new Map<string, VodItem>();
  for (const [key, bucket] of seriesBuckets.entries()) {
    const seasons: VodSeason[] = Array.from(bucket.seasons.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([seasonNumber, eps]) => ({
        seasonNumber,
        name: `Season ${seasonNumber}`,
        posterUrl: bucket.base.posterUrl || undefined,
        episodes: [...eps].sort((a, b) => a.episodeNumber - b.episodeNumber)
      }));

    const seasonCount = seasons.length;
    groupedByTitleKey.set(key, {
      ...bucket.base,
      title: bucket.seriesTitle,
      durationLabel: `${seasonCount} Season${seasonCount === 1 ? '' : 's'}`,
      seasons
    });
  }

  let bucketIdx = 0;
  const bucketList = Array.from(groupedByTitleKey.values());
  return result.map((entry) => {
    if (entry.id.includes('_sergrp_')) {
      const grouped = bucketList[bucketIdx];
      bucketIdx += 1;
      return grouped || entry;
    }
    return entry;
  });
}

export function buildFallbackSeasons(vod: VodItem): VodSeason[] {
  if (vod.seasons && vod.seasons.length > 0) return vod.seasons;
  if (!vod.streamUrl) return [];
  return [
    {
      seasonNumber: 1,
      name: 'Season 1',
      posterUrl: vod.posterUrl || undefined,
      episodes: [
        {
          id: `${vod.id}_s01e01`,
          episodeNumber: 1,
          seasonNumber: 1,
          title: vod.title,
          synopsis: vod.synopsis,
          durationLabel: vod.durationLabel && vod.durationLabel !== 'Series' ? vod.durationLabel : '45m',
          durationMs: vod.durationMs > 0 ? vod.durationMs : 2_700_000,
          thumbnailUrl: vod.posterUrl,
          streamUrl: vod.streamUrl,
          rating: vod.rating
        }
      ]
    }
  ];
}

export function buildEpisodePlaybackVod(series: VodItem, episode: VodEpisode): VodItem {
  const code = `S${padTwo(episode.seasonNumber)}E${padTwo(episode.episodeNumber)}`;
  const genericEpTitle = `episode ${episode.episodeNumber}`;
  const cleanTitle =
    episode.title && episode.title.trim().toLowerCase() !== genericEpTitle
      ? `${series.title} • ${code} ${episode.title.trim()}`
      : `${series.title} • ${code}`;

  return {
    ...series,
    id: episode.id,
    title: cleanTitle,
    type: 'series',
    durationLabel: episode.durationLabel || series.durationLabel,
    durationMs: episode.durationMs > 0 ? episode.durationMs : series.durationMs,
    synopsis: episode.synopsis || series.synopsis,
    posterUrl: episode.thumbnailUrl || series.posterUrl,
    streamUrl: episode.streamUrl
  };
}

export function findNextEpisode(
  seasons: VodSeason[],
  currentEpisodeId: string
): { seasonNumber: number; episode: VodEpisode } | null {
  if (!seasons.length || !currentEpisodeId) return null;
  for (let sIdx = 0; sIdx < seasons.length; sIdx += 1) {
    const season = seasons[sIdx];
    const eIdx = season.episodes.findIndex((ep) => ep.id === currentEpisodeId);
    if (eIdx === -1) continue;
    for (let nextE = eIdx + 1; nextE < season.episodes.length; nextE += 1) {
      const candidate = season.episodes[nextE];
      if (!candidate.isUpcoming && candidate.streamUrl) {
        return { seasonNumber: season.seasonNumber, episode: candidate };
      }
    }
    for (let nextS = sIdx + 1; nextS < seasons.length; nextS += 1) {
      const playable = seasons[nextS].episodes.find((ep) => !ep.isUpcoming && Boolean(ep.streamUrl));
      if (playable) {
        return { seasonNumber: seasons[nextS].seasonNumber, episode: playable };
      }
    }
    return null;
  }
  return null;
}
