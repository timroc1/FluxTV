import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Clock, Heart, Play, RefreshCw, Star } from 'lucide-react';
import { formatEpisodeReleaseDateTime } from '../core/episodeSchedule';
import { padTwo } from '../core/seriesParser';
import { VodEpisode, VodItem, VodSeason } from '../core/types';

interface Props {
  series: VodItem;
  seasons: VodSeason[];
  upcomingEpisodes?: VodEpisode[];
  detailsSynopsis?: string;
  cast?: string;
  director?: string;
  seriesStatus?: string;
  scheduleSummary?: string;
  clockEpochMs?: number;
  isLoading: boolean;
  errorMessage: string | null;
  vodResumeMap: Record<string, number>;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onBack: () => void;
  onRetry: () => void;
  onPlayEpisode: (series: VodItem, episode: VodEpisode, seasons: VodSeason[]) => void;
}

const TAB_UPCOMING = -1;

export const SeriesDetailView: React.FC<Props> = ({
  series,
  seasons,
  upcomingEpisodes = [],
  detailsSynopsis,
  cast,
  director,
  seriesStatus,
  scheduleSummary,
  clockEpochMs = Date.now(),
  isLoading,
  errorMessage,
  vodResumeMap,
  isFavorite = false,
  onToggleFavorite,
  onBack,
  onRetry,
  onPlayEpisode
}) => {
  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number>(seasons[0]?.seasonNumber ?? 1);

  const totalPlayableEpisodes = useMemo(
    () =>
      seasons.reduce(
        (acc, season) => acc + season.episodes.filter((ep) => !ep.isUpcoming && Boolean(ep.streamUrl)).length,
        0
      ),
    [seasons]
  );

  // Locate first or in-progress playable episode
  const primaryEpisode = useMemo<{ seasonNumber: number; episode: VodEpisode; isResume: boolean } | null>(() => {
    let lastInProgress: { seasonNumber: number; episode: VodEpisode } | null = null;
    for (const season of seasons) {
      for (const ep of season.episodes) {
        if (ep.isUpcoming || !ep.streamUrl) continue;
        if ((vodResumeMap[ep.id] ?? 0) > 0) {
          lastInProgress = { seasonNumber: season.seasonNumber, episode: ep };
        }
      }
    }
    if (lastInProgress) {
      return { ...lastInProgress, isResume: true };
    }
    for (const season of seasons) {
      const firstPlayable = season.episodes.find((ep) => !ep.isUpcoming && Boolean(ep.streamUrl));
      if (firstPlayable) {
        return { seasonNumber: season.seasonNumber, episode: firstPlayable, isResume: false };
      }
    }
    return null;
  }, [seasons, vodResumeMap]);

  useEffect(() => {
    if (!seasons.length) {
      if (upcomingEpisodes.length > 0) setSelectedSeasonNum(TAB_UPCOMING);
      return;
    }
    if (primaryEpisode) {
      setSelectedSeasonNum(primaryEpisode.seasonNumber);
    } else {
      setSelectedSeasonNum(seasons[0].seasonNumber);
    }
  }, [series.id, seasons, primaryEpisode, upcomingEpisodes.length]);

  const activeSeason = useMemo(
    () => seasons.find((s) => s.seasonNumber === selectedSeasonNum) || seasons[0] || null,
    [seasons, selectedSeasonNum]
  );

  const displayedEpisodes = useMemo(
    () => (selectedSeasonNum === TAB_UPCOMING ? upcomingEpisodes : activeSeason?.episodes || []),
    [selectedSeasonNum, upcomingEpisodes, activeSeason]
  );

  const nextUpcoming = upcomingEpisodes[0] || null;
  const nextUpcomingFmt = useMemo(
    () => (nextUpcoming ? formatEpisodeReleaseDateTime(nextUpcoming, clockEpochMs) : null),
    [nextUpcoming, clockEpochMs]
  );

  const heroSynopsis = detailsSynopsis || series.synopsis;
  const accent = series.accentColorHex || '#4338CA';

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
      {/* Top Bar */}
      <div
        className="lumina-panel"
        style={{
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12
        }}
      >
        <button
          type="button"
          onClick={onBack}
          className="lumina-focusable"
          style={{
            padding: '7px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            fontWeight: 600
          }}
        >
          <ArrowLeft size={16} /> Back to Series
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, color: '#94A3B8', fontWeight: 600 }}>
          {scheduleSummary && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(59,130,246,0.16)',
                color: '#93C5FD',
                fontSize: 12
              }}
            >
              <Calendar size={13} />
              {seriesStatus ? `${seriesStatus} • ` : ''}
              {scheduleSummary}
            </span>
          )}
          <span>
            {seasons.length > 0
              ? `${seasons.length} Season${seasons.length === 1 ? '' : 's'} • ${totalPlayableEpisodes} Available${
                  upcomingEpisodes.length > 0 ? ` • ${upcomingEpisodes.length} Upcoming` : ''
                }`
              : series.genre}
          </span>
        </div>
      </div>

      {/* Series Header Banner */}
      <div
        className="lumina-panel"
        style={{
          padding: 20,
          background: `linear-gradient(90deg, var(--panel-bg), ${accent}55, var(--panel-bg))`,
          display: 'flex',
          gap: 20,
          alignItems: 'center'
        }}
      >
        <div
          style={{
            width: 112,
            minWidth: 112,
            aspectRatio: '2 / 3',
            borderRadius: 12,
            overflow: 'hidden',
            background: `linear-gradient(180deg, ${accent}BB, #121620)`,
            position: 'relative',
            display: 'flex',
            alignItems: 'flex-end',
            padding: 10
          }}
        >
          {series.posterUrl ? (
            <img
              src={series.posterUrl}
              alt={series.title}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.25 }}>{series.title}</span>
          )}
        </div>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#94A3B8', flexWrap: 'wrap' }}>
            <span
              style={{
                background: 'rgba(59,130,246,0.22)',
                color: '#3B82F6',
                padding: '2px 8px',
                borderRadius: 6,
                fontSize: 11,
                fontWeight: 700
              }}
            >
              SERIES
            </span>
            {seriesStatus && (
              <span
                style={{
                  background: seriesStatus.toLowerCase() === 'running' ? 'rgba(16,185,129,0.2)' : 'rgba(148,163,184,0.2)',
                  color: seriesStatus.toLowerCase() === 'running' ? '#34D399' : '#CBD5E1',
                  padding: '2px 8px',
                  borderRadius: 6,
                  fontSize: 11,
                  fontWeight: 700
                }}
              >
                {seriesStatus.toUpperCase()}
              </span>
            )}
            <span>{series.year}</span>
            <span>•</span>
            <span>{series.genre}</span>
            <span>•</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Star size={13} color="#FACC15" fill="#FACC15" /> {series.rating}
            </span>
          </div>

          <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15 }}>{series.title}</div>

          {heroSynopsis && (
            <div
              style={{
                fontSize: 13,
                color: '#CBD5E1',
                maxWidth: 780,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden'
              }}
            >
              {heroSynopsis}
            </div>
          )}

          {(cast || director) && (
            <div style={{ fontSize: 12, color: '#94A3B8' }}>
              {director ? `Director: ${director}` : ''}
              {director && cast ? ' • ' : ''}
              {cast ? `Cast: ${cast}` : ''}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginTop: 4 }}>
            {primaryEpisode && (
              <button
                type="button"
                onClick={() => onPlayEpisode(series, primaryEpisode.episode, seasons)}
                className="lumina-focusable lumina-primary-btn"
                style={{
                  padding: '10px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                <Play size={16} fill="currentColor" />
                {primaryEpisode.isResume ? 'Resume' : 'Play'} S{padTwo(primaryEpisode.seasonNumber)}E
                {padTwo(primaryEpisode.episode.episodeNumber)}
              </button>
            )}

            {onToggleFavorite && (
              <button
                type="button"
                onClick={onToggleFavorite}
                className={`lumina-focusable ${isFavorite ? 'is-selected' : ''}`}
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
                  color={isFavorite ? '#EF4444' : '#F8FAFC'}
                  fill={isFavorite ? '#EF4444' : 'none'}
                />
                {isFavorite ? 'Favorited' : 'Favorite'}
              </button>
            )}

            {nextUpcoming && nextUpcomingFmt?.dateTimeLabel && (
              <button
                type="button"
                onClick={() => setSelectedSeasonNum(TAB_UPCOMING)}
                className="lumina-focusable"
                style={{
                  padding: '8px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  background: 'rgba(139,92,246,0.16)',
                  borderColor: 'rgba(139,92,246,0.45)',
                  color: '#DDD6FE'
                }}
              >
                <Calendar size={14} color="#C4B5FD" />
                <span>
                  Next Episode S{padTwo(nextUpcoming.seasonNumber)}E{padTwo(nextUpcoming.episodeNumber)}:{' '}
                  {nextUpcomingFmt.dateTimeLabel}
                </span>
                {nextUpcomingFmt.countdownLabel && (
                  <span style={{ color: '#A78BFA', fontWeight: 700 }}>({nextUpcomingFmt.countdownLabel})</span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Body: Loading / Error / Seasons + Episodes */}
      {isLoading ? (
        <div
          className="lumina-panel"
          style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontSize: 15 }}
        >
          Loading seasons, episodes &amp; release schedule…
        </div>
      ) : errorMessage ? (
        <div
          className="lumina-panel"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            padding: 24
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600, color: '#FCA5A5' }}>Could not load episodes</div>
          <div style={{ fontSize: 13, color: '#94A3B8', maxWidth: 460, textAlign: 'center' }}>{errorMessage}</div>
          <button
            type="button"
            onClick={onRetry}
            className="lumina-focusable lumina-primary-btn"
            style={{ padding: '9px 18px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}
          >
            <RefreshCw size={15} /> Retry
          </button>
        </div>
      ) : seasons.length === 0 && upcomingEpisodes.length === 0 ? (
        <div
          className="lumina-panel"
          style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontSize: 15 }}
        >
          No episodes available for this series.
        </div>
      ) : (
        <>
          {/* Season Selector Strip */}
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '2px 2px 4px' }}>
            {seasons.map((season) => {
              const isSelected = selectedSeasonNum === season.seasonNumber;
              return (
                <button
                  key={season.seasonNumber}
                  type="button"
                  onClick={() => setSelectedSeasonNum(season.seasonNumber)}
                  className={`lumina-focusable ${isSelected ? 'is-selected' : ''}`}
                  style={{ padding: '8px 16px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}
                >
                  {season.name} ({season.episodes.length})
                </button>
              );
            })}
            {upcomingEpisodes.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedSeasonNum(TAB_UPCOMING)}
                className={`lumina-focusable ${selectedSeasonNum === TAB_UPCOMING ? 'is-selected' : ''}`}
                style={{
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  color: selectedSeasonNum === TAB_UPCOMING ? '#DDD6FE' : '#C4B5FD'
                }}
              >
                Upcoming ({upcomingEpisodes.length})
              </button>
            )}
          </div>

          {/* Episodes List */}
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingRight: 6 }}>
            {displayedEpisodes.map((ep) => {
              const isUpcoming = Boolean(ep.isUpcoming || !ep.streamUrl);
              const resumeMs = isUpcoming ? 0 : vodResumeMap[ep.id] ?? 0;
              const pct = ep.durationMs > 0 && resumeMs > 0 ? Math.min(100, (resumeMs / ep.durationMs) * 100) : 0;
              const code = `S${padTwo(ep.seasonNumber)}E${padTwo(ep.episodeNumber)}`;
              const rel = formatEpisodeReleaseDateTime(ep, clockEpochMs);

              return (
                <button
                  key={ep.id}
                  type="button"
                  disabled={isUpcoming}
                  onClick={() => {
                    if (!isUpcoming) onPlayEpisode(series, ep, seasons);
                  }}
                  className="lumina-focusable"
                  style={{
                    width: '100%',
                    padding: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 16,
                    textAlign: 'left',
                    opacity: isUpcoming ? 0.85 : 1,
                    cursor: isUpcoming ? 'default' : 'pointer',
                    contain: 'layout style paint'
                  }}
                >
                  <div
                    style={{
                      width: 176,
                      minWidth: 176,
                      height: 100,
                      borderRadius: 10,
                      overflow: 'hidden',
                      position: 'relative',
                      background: `linear-gradient(135deg, ${isUpcoming ? '#5B21B6' : accent}AA, #121620)`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {ep.thumbnailUrl ? (
                      <img
                        src={ep.thumbnailUrl}
                        alt={ep.title}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : null}
                    <div
                      style={{
                        position: 'relative',
                        width: 36,
                        height: 36,
                        borderRadius: 999,
                        background: 'rgba(11,13,18,0.78)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {isUpcoming ? (
                        <Calendar size={16} color="#DDD6FE" />
                      ) : (
                        <Play size={16} fill="#F8FAFC" color="#F8FAFC" />
                      )}
                    </div>
                    <span
                      style={{
                        position: 'absolute',
                        left: 8,
                        top: 8,
                        padding: '2px 7px',
                        borderRadius: 6,
                        background: 'rgba(11,13,18,0.82)',
                        fontSize: 11,
                        fontWeight: 700,
                        color: isUpcoming ? '#DDD6FE' : '#93C5FD'
                      }}
                    >
                      {code}
                    </span>
                    {isUpcoming && (
                      <span
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: 8,
                          padding: '2px 7px',
                          borderRadius: 6,
                          background: 'rgba(139,92,246,0.85)',
                          fontSize: 10,
                          fontWeight: 800,
                          color: '#FFFFFF'
                        }}
                      >
                        UPCOMING
                      </span>
                    )}
                    {pct > 0 && (
                      <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }}>
                        <div className="lumina-progress-track">
                          <div className="lumina-progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ fontSize: 16, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ep.episodeNumber}. {ep.title}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: '#94A3B8', whiteSpace: 'nowrap' }}>
                        {ep.rating && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Star size={12} color="#FACC15" fill="#FACC15" /> {ep.rating}
                          </span>
                        )}
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 6,
                            background: 'rgba(255,255,255,0.08)',
                            color: '#E2E8F0',
                            fontWeight: 600
                          }}
                        >
                          {ep.durationLabel}
                        </span>
                      </div>
                    </div>

                    {rel.dateTimeLabel && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: isUpcoming ? '#C4B5FD' : '#93C5FD', flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                          <Clock size={12} /> {rel.dateTimeLabel}
                        </span>
                        {rel.countdownLabel && (
                          <span
                            style={{
                              padding: '1px 8px',
                              borderRadius: 999,
                              background: 'rgba(139,92,246,0.22)',
                              color: '#DDD6FE',
                              fontWeight: 700,
                              fontSize: 11
                            }}
                          >
                            {rel.countdownLabel}
                          </span>
                        )}
                      </div>
                    )}

                    {ep.synopsis && (
                      <div
                        style={{
                          fontSize: 13,
                          color: '#94A3B8',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}
                      >
                        {ep.synopsis}
                      </div>
                    )}

                    {isUpcoming ? (
                      <div style={{ fontSize: 11, color: '#A78BFA', fontWeight: 600 }}>
                        Scheduled release — not yet available to stream
                      </div>
                    ) : (
                      pct > 0 && (
                        <div style={{ fontSize: 11, color: '#60A5FA', fontWeight: 600 }}>
                          {Math.round(pct)}% watched • Click to resume
                        </div>
                      )
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
