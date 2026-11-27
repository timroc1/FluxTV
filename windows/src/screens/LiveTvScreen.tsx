import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Heart,
  Info,
  Maximize2,
  Moon,
  Pause,
  Play,
  Ratio,
  RefreshCw,
  Search,
  SkipForward,
  SlidersHorizontal,
  Square,
  Subtitles,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { cleanChannelName } from '../core/channelNameCleaner';
import { findCurrentAndNext, programProgressAt, programRemainingMinAt, sliceEpgWindow } from '../core/epgIndexer';
import {
  AspectRatioMode,
  Channel,
  ChannelGroup,
  EpgColumn,
  EpgProgram,
  LiveOverlayMode,
  PlaybackSnapshot,
  QuickActionSheet,
  RailItem,
  SleepTimerOption,
  TrackOption,
  UserSettings,
  VodItem
} from '../core/types';
import { VideoEngine } from '../player/VideoEngine';
import { CollapsibleLeftRail } from '../components/CollapsibleLeftRail';
import { ChannelLogo, QualityBadgeRow } from '../components/QualityBadges';

interface Props {
  engine: VideoEngine;
  snapshot: PlaybackSnapshot;
  overlayMode: LiveOverlayMode;
  activeEpgColumn: EpgColumn;
  selectedRailItem: RailItem;
  groups: ChannelGroup[];
  selectedGroupId: string;
  visibleChannels: Channel[];
  allChannels: Channel[];
  channelById: Map<string, Channel>;
  favoriteIds: Set<string>;
  hiddenIds: Set<string>;
  previewingChannelId: string | null;
  activeChannelId: string | null;
  programsByEpgId: Map<string, EpgProgram[]>;
  recentChannelIds: string[];
  activeVodItem: VodItem | null;
  contextMenuChannelId: string | null;
  quickActionSheet: QuickActionSheet;
  sleepTimer: SleepTimerOption;
  sleepRemainingSec: number;
  settings: UserSettings;
  clockEpochMs: number;
  onSelectRailItem: (item: RailItem) => void;
  onSelectGroup: (groupId: string) => void;
  onEpgColumnFocus: (col: EpgColumn) => void;
  onChannelClickInEpg: (ch: Channel) => void;
  onOpenContextMenu: (channelId: string) => void;
  onDismissContextMenu: () => void;
  onToggleFavorite: (channelId: string) => void;
  onHideChannel: (channelId: string) => void;
  onWatchFullScreen: (ch: Channel) => void;
  onCycleAspectRatio: () => void;
  onCycleSleepTimer: () => void;
  onToggleQuickSheet: (sheet: QuickActionSheet) => void;
  onTogglePlayPause: () => void;
  onStopPlayback: () => void;
  onWakeHud: () => void;
  onOpenQuickActions: () => void;
  onHudHoverChange: (hovered: boolean) => void;
  nextEpisodeLabel?: string | null;
  onPlayNextEpisode?: () => void;
  activeVodFavoriteId?: string | null;
  onBackToVod?: () => void;
  onOpenGuide?: () => void;
  onRefreshEpg?: () => void;
}

function fmtTime(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function fmtDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function objectFitForRatio(mode: AspectRatioMode): 'contain' | 'cover' | 'fill' {
  switch (mode) {
    case 'fit':
      return 'contain';
    case 'fill':
    case 'zoom_4_3':
      return 'cover';
    case 'stretch_16_9':
      return 'fill';
  }
}

const CAT_STEP_PX = 46; // 40px button + 6px gap

interface CategoryGroupsListProps {
  groups: ChannelGroup[];
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  onFocusColumn: () => void;
}

const CategoryGroupsList: React.FC<CategoryGroupsListProps> = React.memo(
  ({ groups, selectedGroupId, onSelectGroup, onFocusColumn }) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [range, setRange] = useState({ start: 0, count: 22 });

    useEffect(() => {
      const el = scrollRef.current;
      if (!el) return;
      const updateCount = () => {
        const nextCount = Math.max(12, Math.ceil(el.clientHeight / CAT_STEP_PX) + 4);
        setRange((r) => (r.count === nextCount ? r : { ...r, count: nextCount }));
      };
      updateCount();
      const ro = new ResizeObserver(updateCount);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    const rafRef = useRef<number | null>(null);
    const handleScroll = useCallback(() => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const el = scrollRef.current;
        if (!el) return;
        const nextStart = Math.max(0, Math.floor(el.scrollTop / CAT_STEP_PX) - 2);
        setRange((r) => (r.start === nextStart ? r : { ...r, start: nextStart }));
      });
    }, []);

    useEffect(() => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    }, []);

    const end = Math.min(groups.length, range.start + range.count);
    const slice = groups.slice(range.start, end);
    const topPx = range.start * CAT_STEP_PX;
    const bottomPx = Math.max(0, (groups.length - end) * CAT_STEP_PX);

    return (
      <div
        className="lumina-panel"
        onFocus={onFocusColumn}
        onMouseEnter={onFocusColumn}
        style={{
          width: 204,
          minWidth: 204,
          height: '100%',
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 600, color: '#94A3B8', padding: '4px 8px' }}>
          Categories ({groups.length})
        </div>
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          style={{ flex: 1, overflowY: 'auto', paddingRight: 2 }}
        >
          <div style={{ height: topPx }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {slice.map((grp) => {
              const selected = grp.id === selectedGroupId;
              return (
                <button
                  key={grp.id}
                  type="button"
                  data-group-id={grp.id}
                  onClick={() => onSelectGroup(grp.id)}
                  className={`lumina-focusable ${selected ? 'is-selected' : ''}`}
                  style={{
                    width: '100%',
                    height: 40,
                    padding: '0 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderRadius: 11,
                    textAlign: 'left'
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: selected ? 700 : 500,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {grp.title}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: selected ? '#3B82F6' : '#94A3B8', marginLeft: 8 }}>
                    {grp.channelCount}
                  </span>
                </button>
              );
            })}
          </div>
          <div style={{ height: bottomPx }} />
        </div>
      </div>
    );
  }
);

interface FocusedInfoProps {
  channel: Channel | null;
  program: EpgProgram | null;
  nextProgram?: EpgProgram | null;
  isPreview: boolean;
  autoClean: boolean;
  clockEpochMs: number;
}

const FocusedProgramInfoCard: React.FC<FocusedInfoProps> = React.memo(
  ({ channel, program, nextProgram, isPreview, autoClean, clockEpochMs }) => {
    if (!channel) {
      return (
        <div
          style={{
            flex: 1,
            minWidth: 0,
            borderRadius: 'var(--radius-card)',
            background: 'var(--card-bg)',
            border: '1px solid var(--border-color)',
            padding: 16,
            color: '#94A3B8'
          }}
        >
          Select a channel to preview
        </div>
      );
    }

    const cleaned = cleanChannelName(channel.rawName, autoClean);
    const isLive =
      program && clockEpochMs >= program.startTimeEpochMs && clockEpochMs < program.endTimeEpochMs;

    return (
      <div
        style={{
          flex: 1,
          minWidth: 0,
          borderRadius: 'var(--radius-card)',
          background: 'var(--card-bg)',
          border: '1px solid var(--border-color)',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{ color: '#3B82F6', fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>
                {channel.number} • {cleaned.displayName}
              </span>
              {isLive && (
                <span className="lumina-live-pill">
                  <span className="lumina-live-dot" /> LIVE
                </span>
              )}
            </div>
            <QualityBadgeRow badges={cleaned.badges} max={3} />
          </div>
          <div
            style={{
              fontSize: 20,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {program?.title || 'Live Channel Broadcast'}
          </div>
          <div style={{ fontSize: 13, color: '#94A3B8', lineHeight: 1.35 }}>
            {program?.description || 'Click or press Enter once to preview here, twice for full-screen.'}
          </div>
          {nextProgram && (
            <div style={{ fontSize: 12, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Up Next ({fmtTime(nextProgram.startTimeEpochMs)}): {nextProgram.title}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {program && (
            <div className="lumina-progress-track">
              <div
                className="lumina-progress-fill"
                style={{ width: `${isLive ? programProgressAt(program, clockEpochMs) * 100 : 0}%` }}
              />
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#94A3B8' }}>
            <span>
              {program
                ? `${fmtTime(program.startTimeEpochMs)} - ${fmtTime(program.endTimeEpochMs)}${
                    isLive ? ` • ${programRemainingMinAt(program, clockEpochMs)}m left` : ''
                  }`
                : 'Live'}
            </span>
            <span style={{ color: isPreview ? '#22C55E' : '#64748B', fontWeight: 600 }}>
              {isPreview
                ? 'Click / Enter again → Full-Screen'
                : 'Click → Preview • Right-Click → Menu'}
            </span>
          </div>
        </div>
      </div>
    );
  }
);

interface EpgChannelRowProps {
  channel: Channel;
  isPreview: boolean;
  isFavorite: boolean;
  autoClean: boolean;
  programs: EpgProgram[];
  timelineStartMs: number;
  timelineEndMs: number;
  timelineOffsetPx: number;
  pxPerMin: number;
  rowHeightPx: number;
  clockEpochMs: number;
  onFocus: (ch: Channel, prog: EpgProgram | null) => void;
  onClickChannel: (ch: Channel) => void;
  onContextMenu: (channelId: string) => void;
}

const EpgChannelRow: React.FC<EpgChannelRowProps> = React.memo(
  ({
    channel,
    isPreview,
    isFavorite,
    autoClean,
    programs,
    timelineStartMs,
    timelineEndMs,
    timelineOffsetPx,
    pxPerMin,
    rowHeightPx,
    clockEpochMs,
    onFocus,
    onClickChannel,
    onContextMenu
  }) => {
    const cleaned = cleanChannelName(channel.rawName, autoClean);
    const rowProgs = useMemo(
      () => sliceEpgWindow(programs, timelineStartMs, timelineEndMs),
      [programs, timelineStartMs, timelineEndMs]
    );

    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          height: rowHeightPx,
          contain: 'layout style paint'
        }}
      >
        <div
          onClick={() => onClickChannel(channel)}
          onContextMenu={(e) => {
            e.preventDefault();
            onContextMenu(channel.id);
          }}
          style={{
            width: 208,
            minWidth: 208,
            height: '100%',
            borderRadius: 'var(--radius-card)',
            background: isPreview ? 'rgba(59,130,246,0.18)' : 'var(--card-bg)',
            border: `2px solid ${isPreview ? 'rgba(59,130,246,0.68)' : 'var(--border-color)'}`,
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            cursor: 'pointer'
          }}
        >
          <ChannelLogo name={cleaned.displayName} logoUrl={channel.logoUrl} size={rowHeightPx <= 52 ? 30 : 36} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: rowHeightPx <= 52 ? 12 : 13,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            >
              <span style={{ color: '#3B82F6', marginRight: 5 }}>{channel.number}</span>
              {cleaned.displayName}
            </div>
            {rowHeightPx > 54 && cleaned.badges.length > 0 && (
              <div style={{ fontSize: 10, color: '#64748B' }}>{cleaned.badges.slice(0, 2).join(' • ')}</div>
            )}
          </div>
          {isFavorite && <Heart size={13} color="#EF4444" fill="#EF4444" />}
        </div>

        <div style={{ flex: 1, height: '100%', overflow: 'hidden' }}>
          <div
            style={{
              display: 'flex',
              gap: 6,
              height: '100%',
              transform: `translate3d(${-timelineOffsetPx}px, 0, 0)`
            }}
          >
            {rowProgs.length === 0 ? (
              <button
                type="button"
                data-channel-id={channel.id}
                onFocus={() => onFocus(channel, null)}
                onMouseEnter={() => onFocus(channel, null)}
                onClick={() => onClickChannel(channel)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onContextMenu(channel.id);
                }}
                className={`lumina-focusable ${isPreview ? 'is-selected' : ''}`}
                style={{
                  width: pxPerMin * 120,
                  minWidth: pxPerMin * 120,
                  height: '100%',
                  padding: '8px 12px',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600 }}>{cleaned.displayName} Live</div>
                <div className="lumina-progress-track">
                  <div className="lumina-progress-fill" style={{ width: '40%' }} />
                </div>
              </button>
            ) : (
              rowProgs.map((prog) => {
                const clampedStart = Math.max(prog.startTimeEpochMs, timelineStartMs);
                const clampedEnd = Math.min(prog.endTimeEpochMs, timelineEndMs);
                const mins = Math.max(20, (clampedEnd - clampedStart) / 60_000);
                const blockW = Math.max(96, mins * pxPerMin - 6);
                const isLive = clockEpochMs >= prog.startTimeEpochMs && clockEpochMs < prog.endTimeEpochMs;
                return (
                  <button
                    key={prog.id}
                    type="button"
                    data-channel-id={channel.id}
                    onFocus={() => onFocus(channel, prog)}
                    onMouseEnter={() => onFocus(channel, prog)}
                    onClick={() => onClickChannel(channel)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onContextMenu(channel.id);
                    }}
                    className={`lumina-focusable ${isPreview && isLive ? 'is-selected' : ''}`}
                    style={{
                      width: blockW,
                      minWidth: blockW,
                      height: '100%',
                      padding: rowHeightPx <= 52 ? '6px 10px' : '8px 12px',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: rowHeightPx <= 52 ? 12 : 13,
                          fontWeight: isLive ? 700 : 500,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {prog.title}
                      </div>
                      {rowHeightPx > 54 && (
                        <div style={{ fontSize: 11, color: '#94A3B8' }}>
                          {fmtTime(prog.startTimeEpochMs)} - {fmtTime(prog.endTimeEpochMs)}
                        </div>
                      )}
                    </div>
                    {isLive && (
                      <div className="lumina-progress-track" style={{ height: 3 }}>
                        <div
                          className="lumina-progress-fill"
                          style={{ width: `${programProgressAt(prog, clockEpochMs) * 100}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }
);

const EMPTY_PROGS: EpgProgram[] = [];

export const LiveTvScreen: React.FC<Props> = ({
  engine,
  snapshot,
  overlayMode,
  selectedRailItem,
  groups,
  selectedGroupId,
  visibleChannels,
  allChannels,
  channelById,
  favoriteIds,
  hiddenIds,
  previewingChannelId,
  activeChannelId,
  programsByEpgId,
  recentChannelIds,
  activeVodItem,
  contextMenuChannelId,
  quickActionSheet,
  sleepTimer,
  sleepRemainingSec,
  settings,
  clockEpochMs,
  onSelectRailItem,
  onSelectGroup,
  onEpgColumnFocus,
  onChannelClickInEpg,
  onOpenContextMenu,
  onDismissContextMenu,
  onToggleFavorite,
  onHideChannel,
  onWatchFullScreen,
  onCycleAspectRatio,
  onCycleSleepTimer,
  onToggleQuickSheet,
  onTogglePlayPause,
  onStopPlayback,
  onWakeHud,
  onOpenQuickActions,
  onHudHoverChange,
  nextEpisodeLabel,
  onPlayNextEpisode,
  activeVodFavoriteId,
  onBackToVod,
  onOpenGuide,
  onRefreshEpg
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const previewSlotRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const epgScrollRef = useRef<HTMLDivElement>(null);
  const lastMouseWakeRef = useRef<number>(0);

  // Local focus state inside LiveTvScreen prevents EPG mouse-hover from re-rendering App.tsx
  const [focusedChannelId, setFocusedChannelId] = useState<string | null>(previewingChannelId);
  const [focusedProgramId, setFocusedProgramId] = useState<string | null>(null);
  const [previewRect, setPreviewRect] = useState<{ left: number; top: number; width: number; height: number } | null>(
    null
  );
  const [epgRange, setEpgRange] = useState({ start: 0, count: 14 });
  const [timelineOffsetPx, setTimelineOffsetPx] = useState(0);
  const [scrubMs, setScrubMs] = useState<number | null>(null);
  const [guideSearch, setGuideSearch] = useState('');
  const deferredGuideSearch = useDeferredValue(guideSearch);

  useEffect(() => {
    setScrubMs(null);
  }, [activeVodItem?.id]);

  const isEpgOpen = overlayMode === 'epg_overlay';
  const isHudVisible = overlayMode === 'hud_visible';
  const isRecentOpen = overlayMode === 'recent_strip';
  const isQuickActions = overlayMode === 'quick_actions';

  useEffect(() => {
    engine.attachVideoElement(videoRef.current);
    return () => {
      engine.attachVideoElement(null);
    };
  }, [engine]);

  useLayoutEffect(() => {
    const measure = () => {
      const rootEl = rootRef.current;
      const slotEl = previewSlotRef.current;
      if (!rootEl || !slotEl || !isEpgOpen) return;
      const r1 = rootEl.getBoundingClientRect();
      const r2 = slotEl.getBoundingClientRect();
      const next = {
        left: Math.round(r2.left - r1.left),
        top: Math.round(r2.top - r1.top),
        width: Math.round(r2.width),
        height: Math.round(r2.height)
      };
      setPreviewRect((prev) =>
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isEpgOpen, settings.visualPreset]);

  const timelineStartMs = useMemo(() => {
    const d = new Date(clockEpochMs);
    d.setMinutes(d.getMinutes() >= 30 ? 30 : 0, 0, 0);
    return d.getTime();
  }, [Math.floor(clockEpochMs / 60_000)]);
  const timelineHours = 4;
  const timelineEndMs = timelineStartMs + timelineHours * 3_600_000;
  const pxPerMin = settings.visualPreset === 'compact_grid' ? 3.4 : settings.visualPreset === 'classic_guide' ? 4.2 : 4.5;
  const rowHeightPx = settings.visualPreset === 'compact_grid' ? 48 : settings.visualPreset === 'classic_guide' ? 62 : 68;
  const rowGapPx = settings.visualPreset === 'compact_grid' ? 4 : 8;
  const totalStep = rowHeightPx + rowGapPx;

  useEffect(() => {
    const el = epgScrollRef.current;
    if (!el || !isEpgOpen) return;
    const updateCount = () => {
      const nextCount = Math.max(8, Math.ceil(el.clientHeight / totalStep) + 4);
      setEpgRange((r) => (r.count === nextCount ? r : { ...r, count: nextCount }));
    };
    updateCount();
    const ro = new ResizeObserver(updateCount);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isEpgOpen, totalStep]);

  // Reset scroll to top when switching category or guide search
  useEffect(() => {
    if (epgScrollRef.current) epgScrollRef.current.scrollTop = 0;
    setEpgRange((r) => (r.start === 0 ? r : { ...r, start: 0 }));
  }, [selectedGroupId, deferredGuideSearch]);

  const guideChannels = useMemo(() => {
    const q = deferredGuideSearch.trim().toLowerCase();
    if (!q) return visibleChannels;
    return visibleChannels.filter((ch) => {
      if (ch.rawName.toLowerCase().includes(q) || String(ch.number).includes(q)) return true;
      const cleaned = cleanChannelName(ch.rawName, settings.autoCleanChannelNames).displayName.toLowerCase();
      if (cleaned.includes(q)) return true;
      const progs = programsByEpgId.get(ch.epgChannelId);
      if (progs && progs.length > 0) {
        const [cur] = findCurrentAndNext(progs, clockEpochMs);
        if (cur && cur.title.toLowerCase().includes(q)) return true;
      }
      return false;
    });
  }, [visibleChannels, deferredGuideSearch, settings.autoCleanChannelNames, programsByEpgId, clockEpochMs]);

  const epgRafRef = useRef<number | null>(null);
  const handleEpgScroll = useCallback(() => {
    if (epgRafRef.current !== null) return;
    epgRafRef.current = requestAnimationFrame(() => {
      epgRafRef.current = null;
      const el = epgScrollRef.current;
      if (!el) return;
      const nextStart = Math.max(0, Math.floor(el.scrollTop / totalStep) - 2);
      setEpgRange((r) => (r.start === nextStart ? r : { ...r, start: nextStart }));
    });
  }, [totalStep]);

  useEffect(() => () => {
    if (epgRafRef.current !== null) cancelAnimationFrame(epgRafRef.current);
  }, []);

  const endRowIdx = Math.min(guideChannels.length, epgRange.start + epgRange.count);
  const virtualSlice = guideChannels.slice(epgRange.start, endRowIdx);
  const topSpacerPx = epgRange.start * totalStep;
  const bottomSpacerPx = Math.max(0, (guideChannels.length - endRowIdx) * totalStep);

  const activeChannel = activeChannelId ? channelById.get(activeChannelId) || null : null;
  const previewChannel = previewingChannelId ? channelById.get(previewingChannelId) || null : null;
  const focusedChannel =
    (focusedChannelId ? channelById.get(focusedChannelId) : null) || previewChannel || guideChannels[0] || null;

  const focusedPrograms = focusedChannel ? programsByEpgId.get(focusedChannel.epgChannelId) || EMPTY_PROGS : EMPTY_PROGS;
  const [focusedCurrentProg, focusedNextProg] = findCurrentAndNext(focusedPrograms, clockEpochMs);
  const focusedProgram =
    focusedPrograms.find((p) => p.id === focusedProgramId) || focusedCurrentProg || focusedPrograms[0] || null;

  const activePrograms = activeChannel ? programsByEpgId.get(activeChannel.epgChannelId) || EMPTY_PROGS : EMPTY_PROGS;
  const [currentActiveProg, nextActiveProg] = findCurrentAndNext(activePrograms, clockEpochMs);

  const recentChannels = useMemo(
    () =>
      recentChannelIds
        .map((id) => channelById.get(id))
        .filter((c): c is Channel => Boolean(c && !hiddenIds.has(c.id) && !c.isHidden)),
    [recentChannelIds, channelById, hiddenIds]
  );

  const favChannels = useMemo(() => {
    if (!isRecentOpen) return [];
    const list: Channel[] = [];
    for (let i = 0; i < allChannels.length; i++) {
      const c = allChannels[i];
      if (favoriteIds.has(c.id) && !hiddenIds.has(c.id) && !c.isHidden) {
        list.push(c);
        if (list.length >= 14) break;
      }
    }
    return list;
  }, [isRecentOpen, allChannels, favoriteIds, hiddenIds]);

  const contextChannel = contextMenuChannelId ? channelById.get(contextMenuChannelId) || null : null;

  const handleRowFocus = useCallback((ch: Channel, prog: EpgProgram | null) => {
    setFocusedChannelId(ch.id);
    setFocusedProgramId(prog ? prog.id : null);
  }, []);

  const handleGroupsColFocus = useCallback(() => onEpgColumnFocus('groups'), [onEpgColumnFocus]);
  const handleRailFocusChange = useCallback(
    (has: boolean) => {
      if (has) onEpgColumnFocus('rail');
    },
    [onEpgColumnFocus]
  );

  const videoBoxStyle: React.CSSProperties =
    isEpgOpen && previewRect
      ? {
          position: 'absolute',
          left: previewRect.left,
          top: previewRect.top,
          width: previewRect.width,
          height: previewRect.height,
          borderRadius: 'var(--radius-card)',
          zIndex: contextChannel ? 1 : 4,
          overflow: 'hidden',
          background: snapshot.streamInfo.decoder === 'Samsung AVPlay (Hardware)' ? 'transparent' : '#000'
        }
      : {
          position: 'absolute',
          left: 0,
          top: 0,
          width: '100%',
          height: '100%',
          borderRadius: 0,
          zIndex: 1,
          overflow: 'hidden',
          background: snapshot.streamInfo.decoder === 'Samsung AVPlay (Hardware)' ? 'transparent' : '#000'
        };

  const isAvPlay = snapshot.streamInfo.decoder === 'Samsung AVPlay (Hardware)';

  return (
    <div
      ref={rootRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: isAvPlay ? 'transparent' : '#0B0D12',
        overflow: 'hidden'
      }}
    >
      {/* Single Persistent Shared Video Surface */}
      <div
        style={videoBoxStyle}
        onMouseMove={() => {
          if (isEpgOpen || isQuickActions || isRecentOpen || contextChannel) return;
          const now = Date.now();
          if (now - lastMouseWakeRef.current > 600) {
            lastMouseWakeRef.current = now;
            onWakeHud();
          }
        }}
        onClick={() => {
          if (!isEpgOpen && !isQuickActions && !isRecentOpen && !contextChannel) {
            onWakeHud();
          }
        }}
        onContextMenu={(e) => {
          if (!isEpgOpen && !contextChannel) {
            e.preventDefault();
            onOpenQuickActions();
          }
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          style={{
            width: '100%',
            height: '100%',
            objectFit: objectFitForRatio(snapshot.aspectRatioMode),
            background: isAvPlay ? 'transparent' : '#000',
            opacity: isAvPlay ? 0 : 1
          }}
        />

        {isEpgOpen && previewChannel && (
          <>
            <div
              style={{
                position: 'absolute',
                left: 10,
                bottom: 10,
                padding: '4px 10px',
                borderRadius: 8,
                background: 'rgba(11,13,18,0.78)',
                fontSize: 11,
                fontWeight: 700,
                color: '#F8FAFC'
              }}
            >
              PREVIEW • {cleanChannelName(previewChannel.rawName, settings.autoCleanChannelNames).displayName}
            </div>
            <div style={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  engine.toggleMute();
                }}
                title={snapshot.muted || !settings.previewAudioEnabled ? 'Unmute / Toggle Audio' : 'Mute Audio'}
                aria-label={snapshot.muted ? 'Unmute audio' : 'Mute audio'}
                className="lumina-focusable"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 8,
                  background: 'rgba(11,13,18,0.82)',
                  color: snapshot.muted || !settings.previewAudioEnabled ? '#94A3B8' : '#F8FAFC',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {snapshot.muted || !settings.previewAudioEnabled ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  engine.togglePlayPause();
                }}
                title={snapshot.isPlaying ? 'Pause' : 'Play'}
                aria-label={snapshot.isPlaying ? 'Pause preview' : 'Play preview'}
                className="lumina-focusable"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 8,
                  background: 'rgba(11,13,18,0.82)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {snapshot.isPlaying ? <Pause size={14} /> : <Play size={14} />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onStopPlayback();
                }}
                title="Stop playback"
                aria-label="Stop playback"
                className="lumina-focusable"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 8,
                  background: 'rgba(11,13,18,0.82)',
                  color: '#FCA5A5',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Square size={13} fill="currentColor" />
              </button>
            </div>
          </>
        )}

        {snapshot.isBuffering && !snapshot.errorMessage && (
          <div
            style={{
              position: 'absolute',
              top: 14,
              right: 14,
              padding: '6px 12px',
              borderRadius: 999,
              background: 'rgba(20, 24, 34, 0.85)',
              border: '1px solid rgba(255,255,255,0.16)',
              fontSize: 12,
              color: '#94A3B8'
            }}
          >
            Buffering…
          </div>
        )}

        {snapshot.errorMessage && (
          <div
            className="lumina-elevated"
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              padding: '14px 18px',
              borderColor: 'rgba(239,68,68,0.65)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700 }}>
              {isEpgOpen ? 'Stream unavailable' : 'Playback interrupted'}
            </div>
            {!isEpgOpen && (
              <>
                <div style={{ fontSize: 12, color: '#94A3B8', maxWidth: 340, textAlign: 'center' }}>
                  {snapshot.errorMessage}
                </div>
                <button
                  type="button"
                  onClick={() => engine.retry()}
                  className="lumina-focusable"
                  style={{ padding: '7px 14px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}
                >
                  <RefreshCw size={14} /> Retry Stream
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Screen B: 3-Column EPG Overlay */}
      {isEpgOpen && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            background: 'var(--scrim-bg)',
            padding: 16,
            display: 'flex',
            gap: 12
          }}
        >
          <CollapsibleLeftRail
            selectedItem={selectedRailItem}
            onSelectItem={onSelectRailItem}
            onFocusChange={handleRailFocusChange}
          />

          <CategoryGroupsList
            groups={groups}
            selectedGroupId={selectedGroupId}
            onSelectGroup={onSelectGroup}
            onFocusColumn={handleGroupsColFocus}
          />

          {/* Column 3: Mini-Preview + Program Details + Horizontal EPG Grid */}
          <div
            className="lumina-panel"
            onFocus={() => onEpgColumnFocus('grid')}
            onMouseEnter={() => onEpgColumnFocus('grid')}
            style={{
              flex: 1,
              minWidth: 0,
              height: '100%',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <div style={{ display: 'flex', gap: 16, height: 182, minHeight: 182 }}>
              <div
                ref={previewSlotRef}
                style={{
                  height: '100%',
                  aspectRatio: '16 / 9',
                  borderRadius: 'var(--radius-card)',
                  border: `1.5px solid ${previewingChannelId ? 'rgba(59,130,246,0.75)' : 'var(--border-color)'}`,
                  background: 'transparent'
                }}
              />

              <FocusedProgramInfoCard
                channel={focusedChannel}
                program={focusedProgram}
                nextProgram={focusedNextProg}
                isPreview={focusedChannel?.id === previewingChannelId}
                autoClean={settings.autoCleanChannelNames}
                clockEpochMs={clockEpochMs}
              />
            </div>

            {/* TV Guide Toolbar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 10,
                  background: 'rgba(59,130,246,0.18)',
                  border: '1px solid rgba(59,130,246,0.45)',
                  color: '#93C5FD',
                  fontSize: 12,
                  fontWeight: 700,
                  whiteSpace: 'nowrap'
                }}
              >
                <CalendarRange size={14} /> TV GUIDE
              </div>

              <div
                style={{
                  flex: 1,
                  minWidth: 200,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '4px 10px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.12)'
                }}
              >
                <Search size={14} color="#3B82F6" />
                <input
                  value={guideSearch}
                  onChange={(e) => setGuideSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && guideSearch) {
                      e.preventDefault();
                      e.stopPropagation();
                      setGuideSearch('');
                    }
                  }}
                  placeholder="Filter channels or current show…"
                  aria-label="Filter TV guide"
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: '#F8FAFC',
                    fontSize: 13
                  }}
                />
                {guideSearch && (
                  <button
                    type="button"
                    onClick={() => setGuideSearch('')}
                    aria-label="Clear guide filter"
                    style={{ background: 'transparent', border: 'none', color: '#94A3B8', cursor: 'pointer', display: 'flex' }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  onClick={() => setTimelineOffsetPx((prev) => Math.max(0, prev - pxPerMin * 60))}
                  title="Jump earlier 1 hour"
                  className="lumina-focusable"
                  style={{ padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600 }}
                >
                  <ChevronLeft size={14} /> 1h
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineOffsetPx(0)}
                  title="Jump to current time"
                  className={`lumina-focusable ${timelineOffsetPx === 0 ? 'is-selected' : ''}`}
                  style={{ padding: '6px 11px', fontSize: 12, fontWeight: 700 }}
                >
                  Now
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTimelineOffsetPx((prev) => Math.min(timelineHours * 60 * pxPerMin - 400, prev + pxPerMin * 60))
                  }
                  title="Jump later 1 hour"
                  className="lumina-focusable"
                  style={{ padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600 }}
                >
                  1h <ChevronRight size={14} />
                </button>
              </div>

              {onRefreshEpg && (
                <button
                  type="button"
                  onClick={onRefreshEpg}
                  title="Refresh EPG guide data"
                  className="lumina-focusable"
                  style={{ padding: '6px 11px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}
                >
                  <RefreshCw size={13} /> Sync Guide
                </button>
              )}

              {previewChannel && (
                <button
                  type="button"
                  onClick={() => onWatchFullScreen(previewChannel)}
                  title="Expand preview to Full-Screen"
                  className="lumina-focusable lumina-primary-btn"
                  style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}
                >
                  <Maximize2 size={13} /> Full Screen
                </button>
              )}
            </div>

            {/* Timeline Header */}
            <div style={{ display: 'flex', alignItems: 'center', height: 28 }}>
              <div style={{ width: 216, minWidth: 216, fontSize: 11, fontWeight: 800, color: '#64748B', paddingLeft: 8 }}>
                CHANNELS ({guideChannels.length})
              </div>
              <div
                style={{
                  flex: 1,
                  overflow: 'hidden',
                  display: 'flex',
                  transform: `translate3d(${-timelineOffsetPx}px, 0, 0)`
                }}
              >
                {Array.from({ length: timelineHours * 2 }).map((_, i) => {
                  const slotMs = timelineStartMs + i * 30 * 60_000;
                  return (
                    <div
                      key={i}
                      style={{
                        width: pxPerMin * 30,
                        minWidth: pxPerMin * 30,
                        fontSize: 12,
                        fontWeight: i === 0 ? 700 : 500,
                        color: i === 0 ? '#3B82F6' : '#94A3B8',
                        paddingLeft: 6
                      }}
                    >
                      {i === 0 ? `NOW • ${fmtTime(slotMs)}` : fmtTime(slotMs)}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Virtualized EPG Rows */}
            {guideChannels.length === 0 ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8' }}>
                {guideSearch.trim()
                  ? `No channels or shows matched “${guideSearch.trim()}”.`
                  : selectedGroupId === '__favorites__'
                    ? 'No favorite channels yet. Right-click any channel to favorite it.'
                    : 'No visible channels in this category.'}
              </div>
            ) : (
              <div
                ref={epgScrollRef}
                onScroll={handleEpgScroll}
                onWheel={(e) => {
                  if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                    setTimelineOffsetPx((prev) =>
                      Math.max(0, Math.min(timelineHours * 60 * pxPerMin - 400, prev + (e.deltaX || e.deltaY)))
                    );
                  }
                }}
                style={{ flex: 1, overflowY: 'auto', paddingRight: 4 }}
              >
                <div style={{ height: topSpacerPx }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: rowGapPx }}>
                  {virtualSlice.map((channel) => (
                    <EpgChannelRow
                      key={channel.id}
                      channel={channel}
                      isPreview={channel.id === previewingChannelId}
                      isFavorite={favoriteIds.has(channel.id)}
                      autoClean={settings.autoCleanChannelNames}
                      programs={programsByEpgId.get(channel.epgChannelId) || EMPTY_PROGS}
                      timelineStartMs={timelineStartMs}
                      timelineEndMs={timelineEndMs}
                      timelineOffsetPx={timelineOffsetPx}
                      pxPerMin={pxPerMin}
                      rowHeightPx={rowHeightPx}
                      clockEpochMs={clockEpochMs}
                      onFocus={handleRowFocus}
                      onClickChannel={onChannelClickInEpg}
                      onContextMenu={onOpenContextMenu}
                    />
                  ))}
                </div>
                <div style={{ height: bottomSpacerPx }} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Channel Context Menu */}
      {contextChannel && (
        <div
          onClick={onDismissContextMenu}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 10,
            background: 'rgba(0,0,0,0.62)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div
            className="lumina-elevated"
            onClick={(e) => e.stopPropagation()}
            style={{ width: 380, padding: 22, display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ fontSize: 19, fontWeight: 700 }}>
              {cleanChannelName(contextChannel.rawName, settings.autoCleanChannelNames).displayName}
            </div>
            <div style={{ fontSize: 13, color: '#94A3B8', marginBottom: 4 }}>
              Channel {contextChannel.number} • {contextChannel.groupTitle}
            </div>

            <button
              type="button"
              onClick={() => onWatchFullScreen(contextChannel)}
              className="lumina-focusable"
              style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}
            >
              <Maximize2 size={18} /> Watch Full-Screen
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(contextChannel.id)}
              className="lumina-focusable"
              style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}
            >
              <Heart
                size={18}
                color={favoriteIds.has(contextChannel.id) ? '#EF4444' : '#F8FAFC'}
                fill={favoriteIds.has(contextChannel.id) ? '#EF4444' : 'none'}
              />
              {favoriteIds.has(contextChannel.id) ? 'Remove from Favorites' : 'Add to Favorites'}
            </button>

            <button
              type="button"
              onClick={() => onHideChannel(contextChannel.id)}
              className="lumina-focusable"
              style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}
            >
              <EyeOff size={18} /> Hide Channel
            </button>

            <button
              type="button"
              onClick={onDismissContextMenu}
              className="lumina-focusable"
              style={{ padding: '10px', textAlign: 'center', color: '#94A3B8' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Screen C: Bottom Floating Pill HUD */}
      {isHudVisible && (activeChannel || activeVodItem) && (
        <div
          className="lumina-pill-glass"
          onMouseEnter={() => onHudHoverChange(true)}
          onMouseLeave={() => onHudHoverChange(false)}
          style={{
            position: 'absolute',
            left: 42,
            right: 42,
            bottom: 28,
            zIndex: 8,
            padding: '16px 22px'
          }}
        >
          {activeVodItem ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {onBackToVod && (
                <button
                  type="button"
                  onClick={onBackToVod}
                  title={activeVodItem.type === 'series' ? 'Back to Series' : 'Back to Movies'}
                  aria-label={activeVodItem.type === 'series' ? 'Back to Series' : 'Back to Movies'}
                  className="lumina-focusable"
                  style={{
                    height: 46,
                    padding: '0 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    whiteSpace: 'nowrap'
                  }}
                >
                  <ArrowLeft size={16} />
                  {activeVodItem.type === 'series' ? 'Series' : 'Movies'}
                </button>
              )}
              <button
                type="button"
                onClick={onTogglePlayPause}
                title={snapshot.isPlaying ? 'Pause' : 'Play'}
                aria-label={snapshot.isPlaying ? 'Pause' : 'Play'}
                className="lumina-focusable"
                style={{ width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                {snapshot.isPlaying ? <Pause size={21} /> : <Play size={21} />}
              </button>
              <button
                type="button"
                onClick={onStopPlayback}
                title="Stop playback"
                aria-label="Stop playback"
                className="lumina-focusable"
                style={{
                  width: 46,
                  height: 46,
                  color: '#FCA5A5',
                  borderColor: 'rgba(239,68,68,0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Square size={18} fill="currentColor" />
              </button>
              <div style={{ flex: 1 }}>
                {(() => {
                  const effectiveDurationMs =
                    snapshot.durationMs > 0 ? snapshot.durationMs : activeVodItem.durationMs;
                  const displayPosMs =
                    scrubMs !== null
                      ? scrubMs
                      : Math.min(snapshot.positionMs, effectiveDurationMs || snapshot.positionMs);
                  const pct = effectiveDurationMs > 0 ? Math.min(100, (displayPosMs / effectiveDurationMs) * 100) : 0;
                  const commitSeek = (valMs: number) => {
                    setScrubMs(null);
                    engine.seekTo(valMs);
                  };
                  return (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 20, fontWeight: 700 }}>{activeVodItem.title}</span>
                        <span style={{ fontSize: 13, color: '#94A3B8' }}>
                          {activeVodItem.year} • {activeVodItem.genre}
                        </span>
                      </div>
                      <div style={{ position: 'relative', height: 18, display: 'flex', alignItems: 'center', margin: '4px 0 2px' }}>
                        <div className="lumina-progress-track" style={{ width: '100%', height: 6 }}>
                          <div className="lumina-progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(1000, effectiveDurationMs || 1000)}
                          step={1000}
                          value={Math.min(Math.max(0, displayPosMs), Math.max(1000, effectiveDurationMs || 1000))}
                          disabled={effectiveDurationMs <= 0}
                          onChange={(e) => setScrubMs(Number(e.target.value))}
                          onMouseUp={(e) => commitSeek(Number((e.currentTarget as HTMLInputElement).value))}
                          onTouchEnd={(e) => commitSeek(Number((e.currentTarget as HTMLInputElement).value))}
                          onPointerUp={(e) => commitSeek(Number((e.currentTarget as HTMLInputElement).value))}
                          onKeyUp={(e) => {
                            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Enter') {
                              commitSeek(Number((e.currentTarget as HTMLInputElement).value));
                            }
                          }}
                          aria-label="Seek playback position"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            opacity: 0,
                            cursor: effectiveDurationMs > 0 ? 'pointer' : 'default'
                          }}
                        />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#94A3B8' }}>
                        <span>Drag bar or ← / → Seek 15s • Space Play/Pause • M Quick Actions</span>
                        <span style={{ color: '#F8FAFC', fontWeight: 600 }}>
                          {fmtDuration(displayPosMs)} / {effectiveDurationMs > 0 ? fmtDuration(effectiveDurationMs) : '--:--'}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 10px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.1)'
                }}
              >
                <button
                  type="button"
                  onClick={() => engine.toggleMute()}
                  title={snapshot.muted ? 'Unmute' : 'Mute'}
                  aria-label={snapshot.muted ? 'Unmute' : 'Mute'}
                  className="lumina-focusable"
                  style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  {snapshot.muted || snapshot.volume === 0 ? <VolumeX size={15} color="#FCA5A5" /> : <Volume2 size={15} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={snapshot.muted ? 0 : Math.round(snapshot.volume * 100)}
                  onChange={(e) => engine.setVolume(Number(e.target.value) / 100)}
                  aria-label="Playback volume"
                  style={{ width: 76, accentColor: '#3B82F6', cursor: 'pointer' }}
                />
              </div>
              {activeVodItem.type === 'series' && nextEpisodeLabel && onPlayNextEpisode && (
                <button
                  type="button"
                  onClick={onPlayNextEpisode}
                  title={`Play next episode (${nextEpisodeLabel})`}
                  aria-label={`Next episode ${nextEpisodeLabel}`}
                  className="lumina-focusable lumina-primary-btn"
                  style={{
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    whiteSpace: 'nowrap'
                  }}
                >
                  <SkipForward size={16} /> Next: {nextEpisodeLabel}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQuickActions}
                title="Quick Actions"
                aria-label="Quick Actions"
                className="lumina-focusable"
                style={{
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 600
                }}
              >
                <SlidersHorizontal size={16} /> Actions
              </button>
            </div>
          ) : activeChannel ? (
            (() => {
              const cleaned = cleanChannelName(activeChannel.rawName, settings.autoCleanChannelNames);
              const progFrac = currentActiveProg ? programProgressAt(currentActiveProg, clockEpochMs) : 1;
              const isFav = favoriteIds.has(activeChannel.id);
              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      onClick={onTogglePlayPause}
                      title={snapshot.isPlaying ? 'Pause' : 'Play'}
                      aria-label={snapshot.isPlaying ? 'Pause' : 'Play'}
                      className="lumina-focusable"
                      style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      {snapshot.isPlaying ? <Pause size={20} /> : <Play size={20} />}
                    </button>
                    <button
                      type="button"
                      onClick={onStopPlayback}
                      title="Stop playback"
                      aria-label="Stop playback"
                      className="lumina-focusable"
                      style={{
                        width: 44,
                        height: 44,
                        color: '#FCA5A5',
                        borderColor: 'rgba(239,68,68,0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <Square size={17} fill="currentColor" />
                    </button>
                  </div>
                  <ChannelLogo name={cleaned.displayName} logoUrl={activeChannel.logoUrl} size={56} />
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ color: '#3B82F6', fontSize: 15, fontWeight: 700 }}>{activeChannel.number}</span>
                      <span style={{ fontSize: 20, fontWeight: 700 }}>{cleaned.displayName}</span>
                      <span className="lumina-live-pill">
                        <span className="lumina-live-dot" /> LIVE
                      </span>
                      {isFav && <Heart size={16} color="#EF4444" fill="#EF4444" />}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 15, fontWeight: 500 }}>
                        {currentActiveProg?.title || 'Live Broadcast'}
                      </span>
                      {currentActiveProg && (
                        <span style={{ fontSize: 13, color: '#94A3B8' }}>
                          {fmtTime(currentActiveProg.startTimeEpochMs)} - {fmtTime(currentActiveProg.endTimeEpochMs)} •{' '}
                          {programRemainingMinAt(currentActiveProg, clockEpochMs)}m left
                        </span>
                      )}
                    </div>
                    <div className="lumina-progress-track" style={{ height: 5 }}>
                      <div className="lumina-progress-fill" style={{ width: `${progFrac * 100}%` }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 12, color: '#94A3B8' }}>
                        {nextActiveProg
                          ? `Up Next (${fmtTime(nextActiveProg.startTimeEpochMs)}): ${nextActiveProg.title}`
                          : '← TV Guide • → Recent • M or Right-Click Quick Actions • F11 Fullscreen'}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <QualityBadgeRow badges={cleaned.badges} />
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '3px 8px',
                            borderRadius: 8,
                            background: 'rgba(255,255,255,0.06)',
                            border: '1px solid rgba(255,255,255,0.1)'
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => engine.toggleMute()}
                            title={snapshot.muted ? 'Unmute' : 'Mute'}
                            aria-label={snapshot.muted ? 'Unmute' : 'Mute'}
                            className="lumina-focusable"
                            style={{ width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            {snapshot.muted || snapshot.volume === 0 ? (
                              <VolumeX size={14} color="#FCA5A5" />
                            ) : (
                              <Volume2 size={14} />
                            )}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={snapshot.muted ? 0 : Math.round(snapshot.volume * 100)}
                            onChange={(e) => engine.setVolume(Number(e.target.value) / 100)}
                            aria-label="Live volume"
                            style={{ width: 68, accentColor: '#3B82F6', cursor: 'pointer' }}
                          />
                        </div>
                        {onOpenGuide && (
                          <button
                            type="button"
                            onClick={onOpenGuide}
                            title="Open TV Guide"
                            aria-label="Open TV Guide"
                            className="lumina-focusable"
                            style={{
                              padding: '5px 11px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 5,
                              fontSize: 12,
                              fontWeight: 600
                            }}
                          >
                            <CalendarRange size={14} /> TV Guide
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onOpenQuickActions}
                          title="Quick Actions"
                          aria-label="Quick Actions"
                          className="lumina-focusable"
                          style={{
                            padding: '5px 10px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: 12,
                            fontWeight: 600
                          }}
                        >
                          <SlidersHorizontal size={14} /> Actions
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : null}
        </div>
      )}

      {/* Screen C: Slide-Out Recent & Favorites Strip */}
      {isRecentOpen && (
        <div
          className="lumina-pill-glass"
          style={{
            position: 'absolute',
            top: 18,
            right: 18,
            bottom: 18,
            width: 340,
            zIndex: 8,
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18, fontWeight: 700 }}>
            <Clock size={19} color="#3B82F6" /> Recent & Favorites
          </div>
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {Array.from(new Map([...recentChannels, ...favChannels].map((c) => [c.id, c])).values())
              .slice(0, 14)
              .map((ch) => {
                const cleaned = cleanChannelName(ch.rawName, settings.autoCleanChannelNames);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onWatchFullScreen(ch)}
                    className={`lumina-focusable ${ch.id === activeChannelId ? 'is-selected' : ''}`}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      textAlign: 'left'
                    }}
                  >
                    <ChannelLogo name={cleaned.displayName} logoUrl={ch.logoUrl} size={36} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{cleaned.displayName}</div>
                      <div style={{ fontSize: 12, color: '#94A3B8' }}>{ch.groupTitle}</div>
                    </div>
                    {favoriteIds.has(ch.id) && <Heart size={14} color="#EF4444" fill="#EF4444" />}
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Screen D: Quick Action Pill Menu */}
      {isQuickActions && (
        <div
          style={{
            position: 'absolute',
            left: 42,
            right: 42,
            bottom: 28,
            zIndex: 9,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14
          }}
        >
          {quickActionSheet === 'audio_subtitles' && (
            <div
              className="lumina-elevated"
              style={{ width: 720, padding: 18, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#94A3B8', marginBottom: 8 }}>Audio Tracks</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {snapshot.audioTracks.map((t: TrackOption) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => engine.selectAudioTrack(t)}
                      className={`lumina-focusable ${t.isSelected ? 'is-selected' : ''}`}
                      style={{ padding: '9px 12px', textAlign: 'left', fontSize: 13 }}
                    >
                      {t.isSelected ? '● ' : '○ '}
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#94A3B8', marginBottom: 8 }}>Subtitles</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {snapshot.subtitleTracks.map((t: TrackOption) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => engine.selectSubtitleTrack(t)}
                      className={`lumina-focusable ${t.isSelected ? 'is-selected' : ''}`}
                      style={{ padding: '9px 12px', textAlign: 'left', fontSize: 13 }}
                    >
                      {t.isSelected ? '● ' : '○ '}
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              {snapshot.audioProxyAvailable && (
                <div
                  style={{
                    gridColumn: '1 / -1',
                    borderTop: '1px solid rgba(255,255,255,0.1)',
                    paddingTop: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10
                  }}
                >
                  <button
                    type="button"
                    onClick={() => engine.toggleAudioCompatibilityMode()}
                    className={`lumina-focusable ${snapshot.audioCompatibilityMode ? 'is-selected' : ''}`}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 13,
                      fontWeight: 600
                    }}
                  >
                    <span>Audio Compatibility Mode (Force AAC Remux for AC-3 / DTS / MKV)</span>
                    <span style={{ color: snapshot.audioCompatibilityMode ? '#3B82F6' : '#94A3B8' }}>
                      {snapshot.audioCompatibilityMode ? 'ACTIVE' : 'AUTO / OFF'}
                    </span>
                  </button>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 14px',
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.1)'
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Audio Sync Offset (Lip-Sync Adjust)</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => engine.adjustAudioSync(-50)}
                        className="lumina-focusable"
                        style={{ padding: '5px 10px', fontSize: 12, fontWeight: 700 }}
                      >
                        -50 ms
                      </button>
                      <button
                        type="button"
                        onClick={() => engine.resetAudioSync()}
                        title="Click to reset audio sync to 0 ms"
                        className={`lumina-focusable ${snapshot.audioSyncOffsetMs !== 0 ? 'is-selected' : ''}`}
                        style={{ padding: '5px 12px', fontSize: 12, fontWeight: 700, minWidth: 74, textAlign: 'center' }}
                      >
                        {snapshot.audioSyncOffsetMs > 0 ? `+${snapshot.audioSyncOffsetMs}` : snapshot.audioSyncOffsetMs} ms
                      </button>
                      <button
                        type="button"
                        onClick={() => engine.adjustAudioSync(50)}
                        className="lumina-focusable"
                        style={{ padding: '5px 10px', fontSize: 12, fontWeight: 700 }}
                      >
                        +50 ms
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {quickActionSheet === 'stream_info' && (
            <div className="lumina-elevated" style={{ width: 720, padding: 18 }}>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Stream Telemetry</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12 }}>
                <Metric label="Resolution" val={snapshot.streamInfo.resolution} />
                <Metric label="Frame Rate" val={snapshot.streamInfo.fps} />
                <Metric label="Video" val={snapshot.streamInfo.videoCodec} />
                <Metric label="Audio" val={snapshot.streamInfo.audioCodec} />
                <Metric
                  label="Bitrate"
                  val={
                    snapshot.streamInfo.bitrateKbps > 0
                      ? `${(snapshot.streamInfo.bitrateKbps / 1000).toFixed(1)} Mbps`
                      : 'Adaptive'
                  }
                />
                <Metric label="Decoder" val={snapshot.streamInfo.decoder} />
              </div>
            </div>
          )}

          <div
            className="lumina-pill-glass"
            style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}
          >
            <button
              type="button"
              onClick={onTogglePlayPause}
              className="lumina-focusable"
              style={{ padding: '10px 15px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              {snapshot.isPlaying ? <Pause size={17} /> : <Play size={17} />}
              {snapshot.isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={onStopPlayback}
              className="lumina-focusable"
              style={{
                padding: '10px 15px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 600,
                color: '#FCA5A5',
                borderColor: 'rgba(239,68,68,0.35)'
              }}
            >
              <Square size={15} fill="currentColor" /> Stop
            </button>
            {!activeVodItem && onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="lumina-focusable"
                style={{ padding: '10px 15px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
              >
                <CalendarRange size={16} /> TV Guide
              </button>
            )}
            {activeVodItem && onBackToVod && (
              <button
                type="button"
                onClick={onBackToVod}
                className="lumina-focusable"
                style={{ padding: '10px 15px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
              >
                <ArrowLeft size={16} /> {activeVodItem.type === 'series' ? 'Back to Series' : 'Back to Movies'}
              </button>
            )}
            {(() => {
              const favTargetId = activeChannel?.id || activeVodFavoriteId || activeVodItem?.id || null;
              if (!favTargetId) return null;
              const isFav = favoriteIds.has(favTargetId);
              return (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(favTargetId)}
                  className={`lumina-focusable ${isFav ? 'is-selected' : ''}`}
                  style={{ padding: '10px 15px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
                >
                  <Heart
                    size={17}
                    color={isFav ? '#EF4444' : '#F8FAFC'}
                    fill={isFav ? '#EF4444' : 'none'}
                  />
                  {isFav ? 'Favorited' : 'Favorite'}
                </button>
              );
            })()}
            <button
              type="button"
              onClick={() => onToggleQuickSheet('audio_subtitles')}
              className={`lumina-focusable ${quickActionSheet === 'audio_subtitles' ? 'is-selected' : ''}`}
              style={{ padding: '10px 15px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              <Subtitles size={17} /> Audio & Subs
            </button>
            <button
              type="button"
              onClick={onCycleAspectRatio}
              className="lumina-focusable"
              style={{ padding: '10px 15px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              <Ratio size={17} /> Ratio: {snapshot.aspectRatioMode.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={onCycleSleepTimer}
              className={`lumina-focusable ${sleepTimer > 0 ? 'is-selected' : ''}`}
              style={{ padding: '10px 15px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              <Moon size={17} /> {sleepTimer === 0 ? 'Sleep: Off' : `Sleep: ${Math.ceil(sleepRemainingSec / 60)}m`}
            </button>
            <button
              type="button"
              onClick={() => engine.toggleMute()}
              className="lumina-focusable"
              style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
            >
              {snapshot.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
              {snapshot.muted ? 'Muted' : `${Math.round(snapshot.volume * 100)}%`}
            </button>
            <button
              type="button"
              onClick={() => onToggleQuickSheet('stream_info')}
              className={`lumina-focusable ${quickActionSheet === 'stream_info' ? 'is-selected' : ''}`}
              style={{ padding: '10px 15px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              <Info size={17} /> Stream Info
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const Metric: React.FC<{ label: string; val: string }> = ({ label, val }) => (
  <div>
    <div style={{ fontSize: 11, color: '#64748B' }}>{label}</div>
    <div style={{ fontSize: 13, fontWeight: 700, fontFamily: 'Consolas, monospace', marginTop: 2 }}>{val}</div>
  </div>
);
