import { groupM3uSeriesItems } from './seriesParser';
import { Channel, VodItem, VodType } from './types';

export interface M3uParseResult {
  epgUrl: string;
  channels: Channel[];
  vodItems: VodItem[];
}

function parseAttributes(line: string): Record<string, string> {
  const map: Record<string, string> = {};
  const dbl = /([A-Za-z0-9_-]+)\s*=\s*"([^"]*)"/g;
  const sgl = /([A-Za-z0-9_-]+)\s*=\s*'([^']*)'/g;
  let m: RegExpExecArray | null;
  while ((m = dbl.exec(line)) !== null) {
    map[m[1].toLowerCase()] = m[2].trim();
  }
  while ((m = sgl.exec(line)) !== null) {
    const k = m[1].toLowerCase();
    if (!(k in map)) map[k] = m[2].trim();
  }
  return map;
}

function extractExtInfTitle(line: string): string {
  let inDbl = false;
  let inSgl = false;
  let splitIdx = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && !inSgl) inDbl = !inDbl;
    else if (ch === "'" && !inDbl) inSgl = !inSgl;
    else if (ch === ',' && !inDbl && !inSgl) splitIdx = i;
  }
  return splitIdx >= 0 && splitIdx + 1 < line.length ? line.slice(splitIdx + 1).trim() : '';
}

export function isVodStreamUrl(url: string): boolean {
  const path = url.toLowerCase().split('?')[0];
  return (
    path.includes('/movie/') ||
    path.includes('/series/') ||
    path.endsWith('.mp4') ||
    path.endsWith('.mkv') ||
    path.endsWith('.avi') ||
    path.endsWith('.mov')
  );
}

export function parseM3uText(content: string, playlistId: string): M3uParseResult {
  let epgUrl = '';
  const channels: Channel[] = [];
  const vodItems: VodItem[] = [];

  let pendingName = '';
  let pendingTvgId = '';
  let pendingLogo = '';
  let pendingGroup = 'General';
  let pendingChNo: number | null = null;
  let hasExtInf = false;
  let channelCounter = 1;

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().replace(/^\uFEFF/, '');
    if (!line) continue;

    if (/^#EXTM3U/i.test(line)) {
      const attrs = parseAttributes(line);
      epgUrl = attrs['url-tvg'] || attrs['x-tvg-url'] || attrs['tvg-url'] || epgUrl;
    } else if (/^#EXTINF:/i.test(line)) {
      const attrs = parseAttributes(line);
      const titlePart = extractExtInfTitle(line);
      pendingName = titlePart || attrs['tvg-name'] || `Channel ${channelCounter}`;
      pendingTvgId = attrs['tvg-id'] || '';
      pendingLogo = attrs['tvg-logo'] || '';
      pendingGroup = attrs['group-title'] || 'General';
      const parsedNum = Number.parseInt(attrs['tvg-chno'] || '', 10);
      pendingChNo = Number.isFinite(parsedNum) ? parsedNum : null;
      hasExtInf = true;
    } else if (/^#EXTGRP:/i.test(line)) {
      const grp = line.slice(line.indexOf(':') + 1).trim();
      if (grp) pendingGroup = grp;
    } else if (!line.startsWith('#')) {
      const streamUrl = line;
      const name = hasExtInf ? pendingName : `Channel ${channelCounter}`;
      const number = pendingChNo ?? channelCounter;
      const group = pendingGroup || 'General';

      if (isVodStreamUrl(streamUrl)) {
        const type: VodType =
          streamUrl.toLowerCase().includes('/series/') || group.toLowerCase().includes('series')
            ? 'series'
            : 'movie';
        vodItems.push({
          id: `${playlistId}_vod_${vodItems.length + 1}`,
          playlistId,
          title: name,
          type,
          genre: group,
          year: 2025,
          rating: '7.8',
          durationLabel: type === 'series' ? 'Series' : 'Movie',
          durationMs: 5_400_000,
          synopsis: `Imported from M3U playlist (${group}).`,
          posterUrl: pendingLogo,
          streamUrl,
          addedEpochMs: Date.now(),
          resumePositionMs: 0,
          accentColorHex: '#1E3A8A'
        });
      } else {
        const id = `${playlistId}_ch_${channelCounter}`;
        channels.push({
          id,
          playlistId,
          number,
          rawName: name,
          groupTitle: group,
          streamUrl,
          logoUrl: pendingLogo,
          epgChannelId: pendingTvgId || id,
          isFavorite: false,
          isHidden: false
        });
        channelCounter++;
      }

      hasExtInf = false;
      pendingName = '';
      pendingTvgId = '';
      pendingLogo = '';
      pendingGroup = 'General';
      pendingChNo = null;
    }
  }

  return { epgUrl: epgUrl.trim(), channels, vodItems: groupM3uSeriesItems(vodItems) };
}
