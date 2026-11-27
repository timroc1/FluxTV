import React, { useMemo, useState } from 'react';
import {
  Clock,
  Film,
  Flame,
  Heart,
  MonitorPlay,
  Play,
  Radio,
  Search,
  Tv,
  ChevronRight
} from 'lucide-react';
import { Channel, EpgProgram, RailItem } from '../core/types';
import { cleanChannelName } from '../core/channelNameCleaner';
import { findCurrentAndNext, programProgressAt } from '../core/epgIndexer';
import { NbaMatchKind, selectTopNbaLiveChannels } from '../core/nbaChannels';
import { CollapsibleLeftRail } from '../components/CollapsibleLeftRail';
import { QualityBadgeRow } from '../components/QualityBadges';
import fluxLogo from '../assets/logo.png';

interface Props {
  allChannels: Channel[];
  channelById: Map<string, Channel>;
  hiddenIds: Set<string>;
  favoriteIds: Set<string>;
  recentChannelIds: string[];
  programsByEpgId: Map<string, EpgProgram[]>;
  moviesCount: number;
  seriesCount: number;
  autoClean: boolean;
  clockEpochMs: number;
  onSelectRailItem: (item: RailItem) => void;
  onWatchChannel: (ch: Channel) => void;
  onToggleFavorite: (channelId: string) => void;
  onOpenSportsGuide: () => void;
}

type NbaFilterTab = 'all' | 'nba' | 'broadcast' | 'favorites';

function formatClock(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
}

function accentForMatch(kind: NbaMatchKind, idx: number): string {
  if (kind === 'nba') {
    const palette = [
      'linear-gradient(135deg, rgba(249,115,22,0.34), rgba(59,130,246,0.22))',
      'linear-gradient(135deg, rgba(239,68,68,0.32), rgba(168,85,247,0.22))',
      'linear-gradient(135deg, rgba(56,189,248,0.30), rgba(249,115,22,0.24))'
    ];
    return palette[idx % palette.length];
  }
  if (kind === 'broadcast') {
    return 'linear-gradient(135deg, rgba(59,130,246,0.30), rgba(139,92,246,0.22))';
  }
  return 'linear-gradient(135deg, rgba(16,185,129,0.26), rgba(59,130,246,0.20))';
}

export const HomeScreen: React.FC<Props> = ({
  allChannels,
  channelById,
  hiddenIds,
  favoriteIds,
  recentChannelIds,
  programsByEpgId,
  moviesCount,
  seriesCount,
  autoClean,
  clockEpochMs,
  onSelectRailItem,
  onWatchChannel,
  onToggleFavorite,
  onOpenSportsGuide
}) => {
  const [filterTab, setFilterTab] = useState<NbaFilterTab>('all');

  const topNbaChannels = useMemo(
    () =>
      selectTopNbaLiveChannels(
        allChannels,
        hiddenIds,
        favoriteIds,
        programsByEpgId,
        clockEpochMs,
        autoClean,
        16
      ),
    [allChannels, hiddenIds, favoriteIds, programsByEpgId, clockEpochMs, autoClean]
  );

  const filteredNba = useMemo(() => {
    if (filterTab === 'nba') return topNbaChannels.filter((x) => x.matchKind === 'nba');
    if (filterTab === 'broadcast') return topNbaChannels.filter((x) => x.matchKind === 'broadcast');
    if (filterTab === 'favorites') {
      return topNbaChannels.filter((x) => favoriteIds.has(x.channel.id) || x.channel.isFavorite);
    }
    return topNbaChannels;
  }, [topNbaChannels, filterTab, favoriteIds]);

  const featured = topNbaChannels[0] || null;
  const featuredProgress = featured?.currentProgram
    ? programProgressAt(featured.currentProgram, clockEpochMs)
    : 0;

  const recentChannels = useMemo(() => {
    const out: Channel[] = [];
    for (const id of recentChannelIds) {
      const ch = channelById.get(id);
      if (ch && !hiddenIds.has(ch.id) && !ch.isHidden) out.push(ch);
      if (out.length >= 6) break;
    }
    return out;
  }, [recentChannelIds, channelById, hiddenIds]);

  const visibleLiveCount = useMemo(
    () => allChannels.filter((c) => !hiddenIds.has(c.id) && !c.isHidden).length,
    [allChannels, hiddenIds]
  );

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        background: 'radial-gradient(circle at 18% 12%, #131E3A 0%, #0B0D12 62%)',
        padding: 16,
        display: 'flex',
        gap: 16,
        overflow: 'hidden'
      }}
    >
      <CollapsibleLeftRail selectedItem="home" onSelectItem={onSelectRailItem} />

      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          overflowY: 'auto',
          paddingRight: 6,
          paddingBottom: 24
        }}
      >
        {/* Top Brand Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <img
              src={fluxLogo}
              alt="FluxTV"
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                objectFit: 'cover',
                border: '1px solid rgba(56,189,248,0.45)',
                boxShadow: '0 8px 24px rgba(56,189,248,0.22)'
              }}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h1
                  style={{
                    margin: 0,
                    fontSize: 26,
                    fontWeight: 800,
                    letterSpacing: '0.03em',
                    background: 'linear-gradient(90deg, #38BDF8, #C084FC)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent'
                  }}
                >
                  FluxTV Home
                </h1>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '3px 9px',
                    borderRadius: 999,
                    background: 'rgba(239,68,68,0.18)',
                    border: '1px solid rgba(239,68,68,0.55)',
                    color: '#FCA5A5',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                >
                  <Radio size={12} /> {topNbaChannels.length} NBA LIVE
                </span>
              </div>
              <div style={{ fontSize: 13, color: '#94A3B8', marginTop: 2 }}>
                Top NBA Live Channels, Live TV Guide & On-Demand Hub
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={() => onSelectRailItem('search')}
              className="lumina-focusable"
              style={{
                padding: '9px 14px',
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                fontWeight: 600
              }}
            >
              <Search size={15} /> Search Channels & VOD
            </button>
            <div
              className="lumina-panel"
              style={{
                padding: '8px 14px',
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                fontWeight: 600,
                color: '#E2E8F0'
              }}
            >
              <Clock size={14} color="#38BDF8" />
              <span>{formatDate(clockEpochMs)}</span>
              <span style={{ color: '#64748B' }}>•</span>
              <span>{formatClock(clockEpochMs)}</span>
            </div>
          </div>
        </div>

        {/* Featured NBA Live Hero Banner */}
        {featured && (
          <div
            className="lumina-panel"
            style={{
              position: 'relative',
              borderRadius: 20,
              padding: '22px 26px',
              background:
                'linear-gradient(115deg, rgba(249,115,22,0.22) 0%, rgba(30,58,138,0.42) 48%, rgba(15,23,42,0.88) 100%)',
              border: '1px solid rgba(249,115,22,0.38)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 24,
              flexWrap: 'wrap',
              boxShadow: '0 20px 50px rgba(0,0,0,0.45)'
            }}
          >
            <div style={{ flex: '1 1 420px', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: '#EF4444',
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                >
                  <Flame size={12} /> FEATURED NBA LIVE
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(249,115,22,0.22)',
                    border: '1px solid rgba(249,115,22,0.55)',
                    color: '#FDBA74'
                  }}
                >
                  {featured.badgeLabel}
                </span>
                <span style={{ fontSize: 12, color: '#CBD5E1', fontWeight: 600 }}>
                  CH {featured.channel.number}
                </span>
                <QualityBadgeRow badges={featured.badges} max={3} />
              </div>

              <h2 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#F8FAFC' }}>
                {featured.displayName}
              </h2>

              <p style={{ margin: '8px 0 0', fontSize: 14, color: '#CBD5E1', maxWidth: 680 }}>
                {featured.currentProgram
                  ? `${featured.currentProgram.title} — ${featured.currentProgram.description}`
                  : 'Live NBA broadcast ready for instant fullscreen streaming with low-latency playback.'}
              </p>

              {featured.currentProgram && (
                <div style={{ marginTop: 12, maxWidth: 420 }}>
                  <div
                    style={{
                      height: 5,
                      borderRadius: 999,
                      background: 'rgba(255,255,255,0.16)',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(6, Math.round(featuredProgress * 100))}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: 'linear-gradient(90deg, #F97316, #38BDF8)'
                      }}
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 18, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  data-tv-autofocus="true"
                  onClick={() => onWatchChannel(featured.channel)}
                  className="lumina-focusable lumina-primary-btn"
                  style={{
                    padding: '11px 22px',
                    borderRadius: 12,
                    fontSize: 14,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    background: 'linear-gradient(90deg, #F97316, #EA580C)',
                    borderColor: 'rgba(253,186,116,0.65)'
                  }}
                >
                  <Play size={16} fill="currentColor" /> Watch Live Now
                </button>
                <button
                  type="button"
                  onClick={onOpenSportsGuide}
                  className="lumina-focusable"
                  style={{
                    padding: '11px 18px',
                    borderRadius: 12,
                    fontSize: 14,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <Tv size={16} /> Open TV Guide
                </button>
              </div>
            </div>

            {featured.channel.logoUrl ? (
              <div
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: 20,
                  background: 'rgba(11,13,18,0.65)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 14,
                  flexShrink: 0
                }}
              >
                <img
                  src={featured.channel.logoUrl}
                  alt={featured.displayName}
                  style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                />
              </div>
            ) : (
              <div
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: 20,
                  background: 'linear-gradient(135deg, rgba(249,115,22,0.35), rgba(56,189,248,0.28))',
                  border: '1px solid rgba(253,186,116,0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <span style={{ fontSize: 28, fontWeight: 900, letterSpacing: '0.06em', color: '#FFFFFF' }}>
                  NBA
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#FDBA74', marginTop: 2 }}>
                  LIVE HD
                </span>
              </div>
            )}
          </div>
        )}

        {/* Top NBA Live Channels Section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Flame size={20} color="#F97316" />
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Top NBA Live Channels</h2>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#94A3B8',
                  background: 'rgba(255,255,255,0.06)',
                  padding: '2px 9px',
                  borderRadius: 999
                }}
              >
                {filteredNba.length}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {(
                [
                  ['all', 'All Top NBA'],
                  ['nba', 'NBA & League Pass'],
                  ['broadcast', 'ESPN / TNT / ABC'],
                  ['favorites', 'Favorites']
                ] as Array<[NbaFilterTab, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterTab(key)}
                  className={`lumina-focusable ${filterTab === key ? 'is-selected' : ''}`}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 600
                  }}
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                onClick={onOpenSportsGuide}
                className="lumina-focusable"
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                All Sports <ChevronRight size={14} />
              </button>
            </div>
          </div>

          {filteredNba.length === 0 ? (
            <div
              className="lumina-panel"
              style={{
                padding: 28,
                borderRadius: 16,
                textAlign: 'center',
                color: '#94A3B8'
              }}
            >
              No matching NBA channels in this filter yet. Try switching to <strong>All Top NBA</strong> or
              opening the <strong>Live TV Guide</strong>.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))',
                gap: 14
              }}
            >
              {filteredNba.map((item, idx) => {
                const isFav = favoriteIds.has(item.channel.id) || item.channel.isFavorite;
                const progress = item.currentProgram
                  ? programProgressAt(item.currentProgram, clockEpochMs)
                  : 0;

                return (
                  <div
                    key={item.channel.id}
                    className="lumina-panel lumina-focusable"
                    role="button"
                    tabIndex={0}
                    onClick={() => onWatchChannel(item.channel)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onWatchChannel(item.channel);
                      }
                    }}
                    style={{
                      borderRadius: 16,
                      padding: 15,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      cursor: 'pointer',
                      textAlign: 'left',
                      background: accentForMatch(item.matchKind, idx),
                      border: '1px solid rgba(255,255,255,0.12)',
                      transition: 'transform 140ms ease, border-color 140ms ease'
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: '#EF4444',
                            boxShadow: '0 0 8px #EF4444'
                          }}
                        />
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#FCA5A5', letterSpacing: '0.05em' }}>
                          {item.badgeLabel}
                        </span>
                        <span style={{ fontSize: 11, color: '#94A3B8', fontWeight: 600 }}>
                          #{item.channel.number}
                        </span>
                      </div>

                      <button
                        type="button"
                        aria-label="Toggle favorite"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(item.channel.id);
                        }}
                        style={{
                          background: 'rgba(11,13,18,0.45)',
                          border: '1px solid rgba(255,255,255,0.14)',
                          borderRadius: 8,
                          padding: '5px 7px',
                          cursor: 'pointer',
                          color: isFav ? '#F43F5E' : '#94A3B8',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Heart size={14} fill={isFav ? '#F43F5E' : 'none'} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      {item.channel.logoUrl ? (
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            minWidth: 44,
                            borderRadius: 10,
                            background: 'rgba(11,13,18,0.65)',
                            border: '1px solid rgba(255,255,255,0.12)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 5
                          }}
                        >
                          <img
                            src={item.channel.logoUrl}
                            alt={item.displayName}
                            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                          />
                        </div>
                      ) : (
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            minWidth: 44,
                            borderRadius: 10,
                            background: 'rgba(11,13,18,0.55)',
                            border: '1px solid rgba(249,115,22,0.42)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: 13,
                            color: '#FDBA74'
                          }}
                        >
                          NBA
                        </div>
                      )}

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: 15,
                            fontWeight: 700,
                            color: '#F8FAFC',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {item.displayName}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: '#CBD5E1',
                            marginTop: 2,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {item.currentProgram?.title || item.channel.groupTitle || 'Live Broadcast'}
                        </div>
                      </div>
                    </div>

                    {item.currentProgram && (
                      <div
                        style={{
                          height: 3,
                          borderRadius: 999,
                          background: 'rgba(255,255,255,0.14)',
                          overflow: 'hidden'
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.max(8, Math.round(progress * 100))}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, #F97316, #38BDF8)'
                          }}
                        />
                      </div>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginTop: 'auto'
                      }}
                    >
                      <QualityBadgeRow badges={item.badges} max={3} />
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#38BDF8',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}
                      >
                        <Play size={12} fill="currentColor" /> Watch
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recently Watched Strip (if any) */}
        {recentChannels.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#E2E8F0' }}>
              Recently Watched
            </h3>
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
              {recentChannels.map((ch) => {
                const cleaned = cleanChannelName(ch.rawName, autoClean);
                const [prog] = findCurrentAndNext(programsByEpgId.get(ch.epgChannelId) || [], clockEpochMs);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onWatchChannel(ch)}
                    className="lumina-panel lumina-focusable"
                    style={{
                      minWidth: 210,
                      maxWidth: 230,
                      padding: '10px 14px',
                      borderRadius: 12,
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3
                    }}
                  >
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color: '#F8FAFC',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {cleaned.displayName}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: '#94A3B8',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {prog?.title || ch.groupTitle || 'Live TV'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Jump Hub Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 12
          }}
        >
          {[
            {
              id: 'live_tv' as RailItem,
              title: 'Live TV Guide',
              sub: `${visibleLiveCount.toLocaleString()} live channels`,
              icon: Tv,
              color: '#38BDF8'
            },
            {
              id: 'movies' as RailItem,
              title: 'Movies',
              sub: `${moviesCount.toLocaleString()} titles`,
              icon: Film,
              color: '#A855F7'
            },
            {
              id: 'series' as RailItem,
              title: 'Series',
              sub: `${seriesCount.toLocaleString()} shows`,
              icon: MonitorPlay,
              color: '#F59E0B'
            },
            {
              id: 'favorites' as RailItem,
              title: 'Favorites',
              sub: `${favoriteIds.size.toLocaleString()} saved`,
              icon: Heart,
              color: '#F43F5E'
            }
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => onSelectRailItem(tile.id)}
                className="lumina-panel lumina-focusable"
                style={{
                  padding: '14px 16px',
                  borderRadius: 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  textAlign: 'left'
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: `${tile.color}22`,
                    border: `1px solid ${tile.color}55`,
                    color: tile.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Icon size={20} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#F8FAFC' }}>{tile.title}</div>
                  <div style={{ fontSize: 12, color: '#94A3B8' }}>{tile.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
