import type { VodItem } from './types';

export interface VodSearchResult {
  matches: VodItem[];
  totalMatches: number;
}

/**
 * Case-insensitive substring search across VOD title, genre, and release year.
 */
export function searchVodItems(items: VodItem[], query: string, limit = 48): VodSearchResult {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return {
      matches: items.slice(0, Math.max(0, limit)),
      totalMatches: items.length
    };
  }

  const matches: VodItem[] = [];
  let totalMatches = 0;
  const maxItems = Math.max(0, limit);

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const titleMatch = item.title.toLowerCase().includes(normalized);
    const genreMatch = item.genre.toLowerCase().includes(normalized);
    const yearMatch = item.year > 0 && String(item.year).includes(normalized);
    if (titleMatch || genreMatch || yearMatch) {
      totalMatches += 1;
      if (matches.length < maxItems) {
        matches.push(item);
      }
    }
  }

  return { matches, totalMatches };
}
