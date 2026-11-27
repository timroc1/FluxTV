import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Heart, ListVideo, Play, Search, Star, X } from 'lucide-react';
import { RailItem, VodEpisode, VodItem, VodSeason, VodType } from '../core/types';
import { searchVodItems } from '../core/vodSearch';
import { CollapsibleLeftRail } from '../components/CollapsibleLeftRail';
import { SeriesDetailView } from '../components/SeriesDetailView';

interface Props {
  vodType: VodType;
  allVodItems: VodItem[];
  vodResumeMap: Record<string, number>;
  favoriteIds: Set<string>;
  selectedRailItem: RailItem;
  selectedSeries: VodItem | null;
  seriesSeasons: VodSeason[];
  seriesDetailsMeta?: {
    synopsis?: string;
    cast?: string;
    director?: string;
    status?: string;
    scheduleSummary?: string;
    upcomingEpisodes?: VodEpisode[];
  } | null;
  clockEpochMs?: number;
  isLoadingSeries: boolean;
  seriesError: string | null;
  onSelectRailItem: (item: RailItem) => void;
  onPlayVod: (item: VodItem) => void;
  onToggleFavorite: (id: string) => void;
  onOpenSeries: (series: VodItem) => void;
  onCloseSeries: () => void;
  onRetrySeries: () => void;
  onPlayEpisode: (series: VodItem, episode: VodEpisode, seasons: VodSeason[]) => void;
}

const INITIAL_RAILS = 8;
const INITIAL_POSTERS_PER_RAIL = 24;
const SEARCH_PAGE_SIZE = 48;

interface VodPosterCardProps {
  vod: VodItem;
  resumeMs: number;
  isFavorite?: boolean;
  width?: number | string;
  onFocusItem: (id: string) => void;
  onPlayItem: (item: VodItem) => void;
}

const VodPosterCard: React.FC<VodPosterCardProps> = React.memo(
  ({ vod, resumeMs, isFavorite = false, width = 154, onFocusItem, onPlayItem }) => {
    const pct = vod.durationMs > 0 ? Math.min(100, (resumeMs / vod.durationMs) * 100) : 0;
    return (
      <button
        type="button"
        onFocus={() => onFocusItem(vod.id)}
        onMouseEnter={() => onFocusItem(vod.id)}
        onClick={() => onPlayItem(vod)}
        className="lumina-focusable"
        style={{
          width,
          minWidth: typeof width === 'number' ? width : undefined,
          padding: 0,
          textAlign: 'left',
          overflow: 'hidden',
          contain: 'layout style paint'
        }}
      >
        <div
          style={{
            width: '100%',
            aspectRatio: '2 / 3',
            background: `linear-gradient(180deg, ${vod.accentColorHex}AA, #121620)`,
            position: 'relative',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}
        >
          {vod.posterUrl ? (
            <img
              src={vod.posterUrl}
              alt={vod.title}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <>
              <span style={{ fontSize: 10, fontWeight: 800, color: 'rgba(255,255,255,0.72)' }}>
                {vod.genre.toUpperCase()}
              </span>
              <span style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.25 }}>{vod.title}</span>
            </>
          )}
          {isFavorite && (
            <div
              style={{
                position: 'absolute',
                top: 8,
                right: 8,
                width: 24,
                height: 24,
                borderRadius: 999,
                background: 'rgba(11,13,18,0.82)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Heart size={13} color="#EF4444" fill="#EF4444" />
            </div>
          )}
          {pct > 0 && (
            <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }}>
              <div className="lumina-progress-track">
                <div className="lumina-progress-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}
        </div>
        <div style={{ padding: '8px 10px' }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {vod.title}
          </div>
          <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>
            {vod.year} • ★ {vod.rating}
          </div>
        </div>
      </button>
    );
  }
);

interface VodPosterRailProps {
  title: string;
  items: VodItem[];
  vodResumeMap: Record<string, number>;
  favoriteIds: Set<string>;
  onFocusItem: (id: string) => void;
  onPlayItem: (item: VodItem) => void;
}

const VodPosterRail: React.FC<VodPosterRailProps> = React.memo(
  ({ title, items, vodResumeMap, favoriteIds, onFocusItem, onPlayItem }) => {
    const [limit, setLimit] = useState(INITIAL_POSTERS_PER_RAIL);
    const visibleItems = useMemo(() => items.slice(0, limit), [items, limit]);
    const hasMore = items.length > limit;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 4 }}>
          <span style={{ fontSize: 17, fontWeight: 600 }}>
            {title} <span style={{ fontSize: 12, color: '#64748B' }}>({items.length})</span>
          </span>
        </div>
        <div style={{ display: 'flex', gap: 14, overflowX: 'auto', padding: '6px 4px 10px' }}>
          {visibleItems.map((vod) => (
            <VodPosterCard
              key={`${title}_${vod.id}`}
              vod={vod}
              resumeMs={vodResumeMap[vod.id] ?? vod.resumePositionMs}
              isFavorite={favoriteIds.has(vod.id)}
              onFocusItem={onFocusItem}
              onPlayItem={onPlayItem}
            />
          ))}
          {hasMore && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + 24)}
              className="lumina-focusable"
              style={{
                width: 140,
                minWidth: 140,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 13,
                fontWeight: 600,
                color: '#3B82F6'
              }}
            >
              + Load {Math.min(24, items.length - limit)} more
            </button>
          )}
        </div>
      </div>
    );
  }
);

export const VodHubScreen: React.FC<Props> = ({
  vodType,
  allVodItems,
  vodResumeMap,
  favoriteIds,
  selectedRailItem,
  selectedSeries,
  seriesSeasons,
  seriesDetailsMeta,
  clockEpochMs,
  isLoadingSeries,
  seriesError,
  onSelectRailItem,
  onPlayVod,
  onToggleFavorite,
  onOpenSeries,
  onCloseSeries,
  onRetrySeries,
  onPlayEpisode
}) => {
  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [railLimit, setRailLimit] = useState(INITIAL_RAILS);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLimit, setSearchLimit] = useState(SEARCH_PAGE_SIZE);
  const deferredQuery = useDeferredValue(searchQuery);

  useEffect(() => {
    setSearchQuery('');
    setSelectedGenre('ALL');
    setRailLimit(INITIAL_RAILS);
    setSearchLimit(SEARCH_PAGE_SIZE);
    setFocusedId(null);
  }, [vodType]);

  const filtered = useMemo(() => allVodItems.filter((v) => v.type === vodType), [allVodItems, vodType]);

  const vodById = useMemo(() => new Map(filtered.map((v) => [v.id, v])), [filtered]);

  const isSearching = deferredQuery.trim().length > 0;
  const searchResult = useMemo(
    () => (isSearching ? searchVodItems(filtered, deferredQuery, searchLimit) : { matches: [], totalMatches: 0 }),
    [filtered, deferredQuery, isSearching, searchLimit]
  );

  const favoriteVodItems = useMemo(() => filtered.filter((v) => favoriteIds.has(v.id)), [filtered, favoriteIds]);

  const genres = useMemo(() => {
    const set = new Set<string>();
    for (const v of filtered) set.add(v.genre || 'General');
    const list = ['ALL'];
    if (favoriteVodItems.length > 0) list.push('__FAVORITES__');
    return [...list, ...Array.from(set).sort()];
  }, [filtered, favoriteVodItems.length]);

  const rails = useMemo(() => {
    if (!filtered.length || isSearching) return [];
    if (selectedGenre === '__FAVORITES__') {
      return favoriteVodItems.length ? [{ title: 'Favorites', items: favoriteVodItems }] : [];
    }
    const base = selectedGenre === 'ALL' ? filtered : filtered.filter((v) => (v.genre || 'General') === selectedGenre);
    const list: Array<{ title: string; items: VodItem[] }> = [];
    if (selectedGenre === 'ALL' && favoriteVodItems.length > 0) {
      list.push({ title: 'Favorites', items: favoriteVodItems });
    }
    const cont = base.filter((v) => (vodResumeMap[v.id] ?? v.resumePositionMs) > 0);
    if (cont.length) list.push({ title: 'Continue Watching', items: cont });
    list.push({
      title: selectedGenre === 'ALL' ? 'Recently Added' : `${selectedGenre} Picks`,
      items: [...base].sort((a, b) => b.addedEpochMs - a.addedEpochMs)
    });
    if (selectedGenre === 'ALL') {
      const byGenre = new Map<string, VodItem[]>();
      for (const v of base) {
        const g = v.genre || 'General';
        const arr = byGenre.get(g) || [];
        arr.push(v);
        byGenre.set(g, arr);
      }
      for (const [genre, items] of [...byGenre.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        list.push({ title: genre, items });
      }
    }
    return list;
  }, [filtered, selectedGenre, vodResumeMap, isSearching, favoriteVodItems]);

  const visibleRails = useMemo(() => rails.slice(0, railLimit), [rails, railLimit]);

  const focusedVod = focusedId ? vodById.get(focusedId) || null : null;
  const hero = isSearching
    ? focusedVod && searchResult.matches.some((m) => m.id === focusedVod.id)
      ? focusedVod
      : searchResult.matches[0] || focusedVod || filtered[0] || null
    : focusedVod || filtered[0] || null;
  const heroResumeMs = hero ? vodResumeMap[hero.id] ?? hero.resumePositionMs : 0;
  const heroAccent = hero?.accentColorHex || '#1E3A8A';

  const handleFocusItem = useCallback((id: string) => setFocusedId(id), []);
  const handleActivateItem = useCallback(
    (item: VodItem) => {
      if (vodType === 'series') onOpenSeries(item);
      else onPlayVod(item);
    },
    [vodType, onOpenSeries, onPlayVod]
  );

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: `radial-gradient(circle at 60% 15%, ${(selectedSeries?.accentColorHex || heroAccent)}44, #0B0D12 72%)`,
        padding: 18,
        display: 'flex',
        gap: 16
      }}
    >
      <CollapsibleLeftRail selectedItem={selectedRailItem} onSelectItem={onSelectRailItem} />

      {vodType === 'series' && selectedSeries ? (
        <SeriesDetailView
          series={selectedSeries}
          seasons={seriesSeasons}
          upcomingEpisodes={seriesDetailsMeta?.upcomingEpisodes}
          detailsSynopsis={seriesDetailsMeta?.synopsis}
          cast={seriesDetailsMeta?.cast}
          director={seriesDetailsMeta?.director}
          seriesStatus={seriesDetailsMeta?.status}
          scheduleSummary={seriesDetailsMeta?.scheduleSummary}
          clockEpochMs={clockEpochMs}
          isLoading={isLoadingSeries}
          errorMessage={seriesError}
          vodResumeMap={vodResumeMap}
          isFavorite={favoriteIds.has(selectedSeries.id)}
          onToggleFavorite={() => onToggleFavorite(selectedSeries.id)}
          onBack={onCloseSeries}
          onRetry={onRetrySeries}
          onPlayEpisode={onPlayEpisode}
        />
      ) : !hero ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8' }}>
          No {vodType === 'movie' ? 'Movies' : 'Series'} available in active playlists.
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          {/* In-Hub Search Bar */}
          <div
            className="lumina-panel"
            style={{
              padding: '10px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 12
            }}
          >
            <span style={{ fontSize: 15, fontWeight: 700, color: '#F8FAFC', whiteSpace: 'nowrap' }}>
              {vodType === 'movie' ? 'Movies' : 'Series'}
            </span>
            <div style={{ width: 1, height: 22, background: 'rgba(255,255,255,0.12)' }} />
            <Search size={18} color="#3B82F6" />
            <input
              className="lumina-input"
              style={{ flex: 1, padding: '8px 12px', fontSize: 14 }}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchLimit(SEARCH_PAGE_SIZE);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  e.stopPropagation();
                  setSearchQuery('');
                  setSearchLimit(SEARCH_PAGE_SIZE);
                }
              }}
              placeholder={
                vodType === 'movie'
                  ? `Search ${filtered.length} movies by title, genre, or year…`
                  : `Search ${filtered.length} series by title, genre, or year…`
              }
              aria-label={vodType === 'movie' ? 'Search movies' : 'Search series'}
            />
            {isSearching && (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#93C5FD',
                  background: 'rgba(59,130,246,0.18)',
                  padding: '4px 10px',
                  borderRadius: 999,
                  whiteSpace: 'nowrap'
                }}
              >
                {searchResult.totalMatches} {searchResult.totalMatches === 1 ? 'match' : 'matches'}
              </span>
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchLimit(SEARCH_PAGE_SIZE);
                }}
                className="lumina-focusable"
                title="Clear search"
                aria-label="Clear search"
                style={{
                  padding: '7px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  fontWeight: 600
                }}
              >
                <X size={15} /> Clear
              </button>
            )}
          </div>

          {/* Hero Banner */}
          <div
            className="lumina-panel"
            style={{
              height: 214,
              padding: 22,
              background: `linear-gradient(90deg, var(--panel-bg), ${hero.accentColorHex}55, var(--panel-bg))`,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 8
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#94A3B8' }}>
              <span
                style={{
                  background: 'rgba(59,130,246,0.22)',
                  color: '#3B82F6',
                  padding: '2px 8px',
                  borderRadius: 6,
                  fontWeight: 700,
                  fontSize: 11
                }}
              >
                {hero.type.toUpperCase()}
              </span>
              <span>{hero.year}</span>
              <span>•</span>
              <span>{hero.durationLabel}</span>
              <span>•</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#EAB308', fontWeight: 700 }}>
                <Star size={13} fill="#EAB308" /> {hero.rating}
              </span>
            </div>

            <div style={{ fontSize: 28, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {hero.title}
            </div>

            <div
              style={{
                maxWidth: '72%',
                color: '#CBD5E1',
                fontSize: 14,
                lineHeight: 1.4,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden'
              }}
            >
              {hero.synopsis}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 4 }}>
              <button
                type="button"
                onClick={() => handleActivateItem(hero)}
                className="lumina-focusable lumina-primary-btn"
                style={{
                  padding: '10px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 15,
                  fontWeight: 600
                }}
              >
                {vodType === 'series' ? <ListVideo size={17} /> : <Play size={17} fill="currentColor" />}
                {vodType === 'series' ? 'Seasons & Episodes' : heroResumeMs > 0 ? 'Resume' : 'Play'}
              </button>

              <button
                type="button"
                onClick={() => onToggleFavorite(hero.id)}
                className={`lumina-focusable ${favoriteIds.has(hero.id) ? 'is-selected' : ''}`}
                style={{
                  padding: '10px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                <Heart
                  size={16}
                  color={favoriteIds.has(hero.id) ? '#EF4444' : '#F8FAFC'}
                  fill={favoriteIds.has(hero.id) ? '#EF4444' : 'none'}
                />
                {favoriteIds.has(hero.id) ? 'Favorited' : 'Favorite'}
              </button>

              {heroResumeMs > 0 && hero.durationMs > 0 && (
                <div style={{ width: 180 }}>
                  <div className="lumina-progress-track">
                    <div
                      className="lumina-progress-fill"
                      style={{ width: `${Math.min(100, (heroResumeMs / hero.durationMs) * 100)}%` }}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>
                    {Math.round((heroResumeMs / hero.durationMs) * 100)}% watched
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Genre Filter Strip (hidden while searching) */}
          {!isSearching && genres.length > 2 && (
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '2px 2px 4px' }}>
              {genres.slice(0, 24).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setSelectedGenre(g);
                    setRailLimit(INITIAL_RAILS);
                  }}
                  className={`lumina-focusable ${selectedGenre === g ? 'is-selected' : ''}`}
                  style={{ padding: '6px 14px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}
                >
                  {g === 'ALL' ? 'All Genres' : g === '__FAVORITES__' ? `★ Favorites (${favoriteVodItems.length})` : g}
                </button>
              ))}
            </div>
          )}

          {/* Search Grid or Poster Rails */}
          {isSearching ? (
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14, paddingRight: 6 }}>
              {searchResult.matches.length === 0 ? (
                <div
                  className="lumina-panel"
                  style={{
                    flex: 1,
                    minHeight: 180,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                    color: '#94A3B8'
                  }}
                >
                  <div style={{ fontSize: 15 }}>
                    No {vodType === 'movie' ? 'movies' : 'series'} matched “{deferredQuery.trim()}”.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchLimit(SEARCH_PAGE_SIZE);
                    }}
                    className="lumina-focusable"
                    style={{ padding: '8px 16px', fontSize: 13, fontWeight: 600 }}
                  >
                    Clear Search
                  </button>
                </div>
              ) : (
                <>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(154px, 1fr))',
                      gap: 14,
                      padding: '4px 4px 10px'
                    }}
                  >
                    {searchResult.matches.map((vod) => (
                      <VodPosterCard
                        key={`search_${vod.id}`}
                        vod={vod}
                        resumeMs={vodResumeMap[vod.id] ?? vod.resumePositionMs}
                        isFavorite={favoriteIds.has(vod.id)}
                        width="100%"
                        onFocusItem={handleFocusItem}
                        onPlayItem={handleActivateItem}
                      />
                    ))}
                  </div>
                  {searchResult.totalMatches > searchResult.matches.length && (
                    <button
                      type="button"
                      onClick={() => setSearchLimit((l) => l + SEARCH_PAGE_SIZE)}
                      className="lumina-focusable"
                      style={{ padding: '12px 18px', alignSelf: 'center', fontSize: 14, fontWeight: 600 }}
                    >
                      Load More Results ({searchResult.totalMatches - searchResult.matches.length} remaining)
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18, paddingRight: 6 }}>
              {visibleRails.map((rail) => (
                <VodPosterRail
                  key={rail.title}
                  title={rail.title}
                  items={rail.items}
                  vodResumeMap={vodResumeMap}
                  favoriteIds={favoriteIds}
                  onFocusItem={handleFocusItem}
                  onPlayItem={handleActivateItem}
                />
              ))}
              {rails.length > railLimit && (
                <button
                  type="button"
                  onClick={() => setRailLimit((r) => r + 8)}
                  className="lumina-focusable"
                  style={{ padding: '12px 18px', alignSelf: 'center', fontSize: 14, fontWeight: 600 }}
                >
                  Load More Categories ({rails.length - railLimit} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
