import { QualityBadge } from './types';

export interface CleanedChannelTitle {
  displayName: string;
  badges: QualityBadge[];
}

const LEADING_BRACKET_PREFIX_RE =
  /^\s*(\[[A-Za-z0-9._\-\s]{1,12}]|\([A-Za-z0-9._\-\s]{1,12}\)|\|[A-Za-z0-9._\-\s]{1,12}\|)\s*[:|\-•]*\s*/;

const LEADING_COUNTRY_OR_PROVIDER_RE =
  /^\s*(?:US|UK|CA|AU|DE|FR|ES|IT|NL|PT|BR|MX|IN|VIP|RAW|FHD|UHD|4K|HD|SD|HEVC|H265|H\.265|LIVE|TV|CH|PRIME|PRO|PPV|BACK|BACKUP)\s*(?:\||:|\/\/|-|>|•)\s*/i;

const BRACKETED_QUALITY_RE =
  /\s*[\[(]\s*(?:4K|UHD|2160P|FHD|1080P|HD|720P|SD|480P|HDR10\+?|HDR|DV|DOLBY\s*VISION|HEVC|H\.?265|H\.?264|AVC|AV1|60\s*FPS|50\s*FPS|5\.1|ATMOS|RAW|VIP|BACKUP|MULTI-?SUB)\s*[\])]\s*/gi;

const INLINE_QUALITY_RE =
  /(?:^|\s|\||\/|•|-)(?:4K|UHD|2160P|FHD|1080P|HD|720P|SD|480P|HDR10\+?|HDR|DV|HEVC|H\.?265|H\.?264|AV1|60\s*FPS|50\s*FPS|5\.1|ATMOS|VIP|RAW)(?=$|\s|\||\/|•|-)/gi;

const MULTI_WS_RE = /\s{2,}/g;
const EDGE_SEP_RE = /^[\s|\-:•/]+|[\s|\-:•/]+$/g;

const MAX_CACHE_ENTRIES = 50_000;
const cleanCache = new Map<string, CleanedChannelTitle>();

function hasToken(upper: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^A-Z0-9])${escaped}($|[^A-Z0-9])`).test(upper);
}

export function extractQualityBadges(rawName: string): QualityBadge[] {
  if (!rawName.trim()) return [];
  const upper = rawName.toUpperCase();
  const badges: QualityBadge[] = [];

  if (hasToken(upper, '4K') || hasToken(upper, 'UHD') || hasToken(upper, '2160P')) {
    badges.push('4K');
  } else if (hasToken(upper, 'FHD') || hasToken(upper, '1080P')) {
    badges.push('FHD');
  } else if (hasToken(upper, 'HD') || hasToken(upper, '720P')) {
    badges.push('HD');
  } else if (hasToken(upper, 'SD') || hasToken(upper, '480P')) {
    badges.push('SD');
  }

  if (hasToken(upper, 'HDR') || hasToken(upper, 'HDR10') || hasToken(upper, 'HDR10+') || hasToken(upper, 'DV')) {
    badges.push('HDR');
  }
  if (/\b60\s*FPS\b/.test(upper)) badges.push('60fps');
  else if (/\b50\s*FPS\b/.test(upper)) badges.push('50fps');

  if (upper.includes('5.1')) badges.push('5.1');
  if (hasToken(upper, 'ATMOS')) badges.push('ATMOS');
  if (hasToken(upper, 'HEVC') || hasToken(upper, 'H265') || upper.includes('H.265')) badges.push('HEVC');
  if (hasToken(upper, 'AV1')) badges.push('AV1');

  return Array.from(new Set(badges));
}

export function cleanChannelName(rawName: string, enabled = true): CleanedChannelTitle {
  const cacheKey = `${enabled ? '1' : '0'}:${rawName}`;
  const cached = cleanCache.get(cacheKey);
  if (cached) return cached;

  const trimmed = rawName.trim();
  const badges = extractQualityBadges(trimmed);
  let result: CleanedChannelTitle;

  if (!enabled || !trimmed) {
    result = { displayName: trimmed, badges };
  } else {
    let working = trimmed;
    for (let i = 0; i < 5; i++) {
      const next = working
        .replace(LEADING_BRACKET_PREFIX_RE, '')
        .replace(LEADING_COUNTRY_OR_PROVIDER_RE, '')
        .trim();
      if (next === working) break;
      working = next;
    }

    working = working
      .replace(BRACKETED_QUALITY_RE, ' ')
      .replace(INLINE_QUALITY_RE, ' ')
      .replace(EDGE_SEP_RE, '')
      .replace(MULTI_WS_RE, ' ')
      .trim();

    result = {
      displayName: working || trimmed,
      badges
    };
  }

  if (cleanCache.size >= MAX_CACHE_ENTRIES) {
    cleanCache.clear();
  }
  cleanCache.set(cacheKey, result);
  return result;
}
