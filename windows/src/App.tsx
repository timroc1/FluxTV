import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildDemoBundle } from './core/demoData';
import { buildEpgIndex, pruneProgramsWindow } from './core/epgIndexer';
import { fetchTvmazeSeriesSchedule, mergeSeasonsWithSchedule } from './core/episodeSchedule';
import { parseM3uText } from './core/m3uParser';
import { menuAudio } from './core/menuAudio';
import { buildEpisodePlaybackVod, buildFallbackSeasons, findNextEpisode, padTwo } from './core/seriesParser';
import {
  AspectRatioMode,
  Channel,
  ChannelGroup,
  DEFAULT_SETTINGS,
  EpgColumn,
  EpgProgram,
  LiveOverlayMode,
  LuminaCatalogData,
  LuminaPrefsData,
  MainDestination,
  OnboardingSubmission,
  PlaylistSource,
  QuickActionSheet,
  RailItem,
  SleepTimerOption,
  UserSettings,
  VodEpisode,
  VodItem,
  VodSeason
} from './core/types';
import { parseXmltvText } from './core/xmltvParser';
import {
  extractXtreamSeriesId,
  fetchTextAdaptive,
  fetchXtreamBundle,
  fetchXtreamSeriesInfo,
  XtreamSeriesDetails
} from './core/xtreamClient';
import { VideoEngine } from './player/VideoEngine';
import { LiveTvScreen } from './screens/LiveTvScreen';
import { HomeScreen } from './screens/HomeScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { SearchScreen } from './screens/SearchScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { VodHubScreen } from './screens/VodHubScreen';

const GROUP_FAV = '__favorites__';
const GROUP_ALL = '__all__';

function computeGroups(channels: Channel[], favoriteIds: Set<string>, hiddenIds: Set<string>): ChannelGroup[] {
  let visibleCount = 0;
  let favCount = 0;
  const byCat = new Map<string, number>();

  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i];
    if (hiddenIds.has(ch.id) || ch.isHidden) continue;
    visibleCount++;
    if (favoriteIds.has(ch.id)) favCount++;
    const k = ch.groupTitle || 'General';
    byCat.set(k, (byCat.get(k) || 0) + 1);
  }

  const groups: ChannelGroup[] = [
    { id: GROUP_FAV, title: 'Favorites', channelCount: favCount, isSpecial: true },
    { id: GROUP_ALL, title: 'All Channels', channelCount: visibleCount, isSpecial: true }
  ];
  for (const [title, channelCount] of [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    groups.push({ id: title, title, channelCount, isSpecial: false });
  }
  return groups;
}

function filterGroup(channels: Channel[], groupId: string, favoriteIds: Set<string>, hiddenIds: Set<string>): Channel[] {
  const res: Channel[] = [];
  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i];
    if (hiddenIds.has(ch.id) || ch.isHidden) continue;
    if (groupId === GROUP_FAV) {
      if (favoriteIds.has(ch.id)) res.push(ch);
    } else if (groupId === GROUP_ALL || (ch.groupTitle || 'General') === groupId) {
      res.push(ch);
    }
  }
  return res;
}

export const App: React.FC = () => {
  const engineRef = useRef<VideoEngine | null>(null);
  if (!engineRef.current) engineRef.current = new VideoEngine();
  const engine = engineRef.current;

  const [snapshot, setSnapshot] = useState(() => engine.getSnapshot());
  const [destination, setDestination] = useState<MainDestination>('onboarding');
  const [overlayMode, setOverlayMode] = useState<LiveOverlayMode>('epg_overlay');
  const [activeEpgColumn, setActiveEpgColumn] = useState<EpgColumn>('grid');
  const [selectedRailItem, setSelectedRailItem] = useState<RailItem>('live_tv');

  // Heavy catalog data (persisted ONLY on playlist import/delete/EPG sync)
  const [playlists, setPlaylists] = useState<PlaylistSource[]>([]);
  const [allChannels, setAllChannels] = useState<Channel[]>([]);
  const [programs, setPrograms] = useState<EpgProgram[]>([]);
  const [vodItems, setVodItems] = useState<VodItem[]>([]);

  // Lightweight user prefs (persisted via debounced <5KB lumina-prefs.json)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set());
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [vodResumeMap, setVodResumeMap] = useState<Record<string, number>>({});
  const [recentChannelIds, setRecentChannelIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const [selectedGroupId, setSelectedGroupId] = useState<string>(GROUP_ALL);
  const [previewingChannelId, setPreviewingChannelId] = useState<string | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [activeVodItem, setActiveVodItem] = useState<VodItem | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<VodItem | null>(null);
  const [seriesDetailsMap, setSeriesDetailsMap] = useState<Record<string, XtreamSeriesDetails>>({});
  const [isLoadingSeries, setIsLoadingSeries] = useState(false);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [seriesFetchNonce, setSeriesFetchNonce] = useState(0);
  const [activeSeriesPlayback, setActiveSeriesPlayback] = useState<{
    series: VodItem;
    seasons: VodSeason[];
    episodeId: string;
  } | null>(null);
  const [contextMenuChannelId, setContextMenuChannelId] = useState<string | null>(null);
  const [quickActionSheet, setQuickActionSheet] = useState<QuickActionSheet>('none');
  const [sleepTimer, setSleepTimer] = useState<SleepTimerOption>(0);
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [clockEpochMs, setClockEpochMs] = useState(() => Date.now());
  const [storeHydrated, setStoreHydrated] = useState(false);

  const hudTimerRef = useRef<number | null>(null);
  const hudHoveredRef = useRef(false);
  const lastBackRailRef = useRef<number>(-1);
  const prefsSaveTimerRef = useRef<number | null>(null);
  const scheduleFetchedIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const t = window.setInterval(() => setClockEpochMs(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => engine.subscribe(setSnapshot), [engine]);

  useEffect(() => {
    window.luminaBridge
      ?.getMediaProxyUrl?.()
      .then((url) => {
        if (url) engine.setMediaProxyBaseUrl(url);
      })
      .catch(() => {});

    const onBeforeUnload = () => {
      engine.stop();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [engine]);

  useEffect(() => {
    document.documentElement.setAttribute('data-preset', settings.visualPreset);
    engine.applyConfig(settings.bufferSize, settings.decoderMode);
    menuAudio.setEnabled(settings.menuAudioEnabled);
    menuAudio.setVolumeLevel(settings.menuAudioVolume);
  }, [settings, engine]);

  useEffect(() => {
    const muteGuidePreview =
      destination === 'live_tv' && overlayMode === 'epg_overlay' && !settings.previewAudioEnabled;
    engine.setPreviewMuted(muteGuidePreview);
  }, [destination, overlayMode, settings.previewAudioEnabled, engine]);

  const persistCatalog = useCallback(
    (nextPlaylists: PlaylistSource[], nextChannels: Channel[], nextPrograms: EpgProgram[], nextVod: VodItem[]) => {
      const bridge = window.luminaBridge;
      if (!bridge?.saveCatalog) return;
      const catalog: LuminaCatalogData = {
        playlists: nextPlaylists,
        channels: nextChannels,
        programs: pruneProgramsWindow(nextPrograms),
        vodItems: nextVod
      };
      bridge.saveCatalog(catalog).catch(() => {});
    },
    []
  );

  // Hydrate persisted store once on launch
  useEffect(() => {
    const bridge = window.luminaBridge;
    if (!bridge) {
      setStoreHydrated(true);
      return;
    }
    bridge
      .loadStore()
      .then((data) => {
        if (data && data.playlists?.length) {
          const channels = data.channels || [];
          const favSet = new Set<string>(data.favoriteIds || []);
          const hidSet = new Set<string>(data.hiddenIds || []);
          if (!data.favoriteIds) {
            for (const c of channels) if (c.isFavorite) favSet.add(c.id);
          }
          if (!data.hiddenIds) {
            for (const c of channels) if (c.isHidden) hidSet.add(c.id);
          }

          setPlaylists(data.playlists);
          setAllChannels(channels);
          setPrograms(data.programs || []);
          setVodItems(data.vodItems || []);
          setFavoriteIds(favSet);
          setHiddenIds(hidSet);
          setVodResumeMap(data.vodResumeMap || {});
          setRecentChannelIds(data.recentChannelIds || []);
          setSettings({ ...DEFAULT_SETTINGS, ...(data.settings || {}) });

          const first = channels.find((c) => !hidSet.has(c.id) && !c.isHidden);
          if (first) {
            setPreviewingChannelId(first.id);
            setActiveChannelId(first.id);
          }
          setDestination('home');
          setSelectedRailItem('home');
          setOverlayMode('epg_overlay');
        }
      })
      .finally(() => setStoreHydrated(true));
  }, [engine]);

  // Debounced <5KB prefs write (never writes 58MB catalog on clicks/scrolls/VOD ticks)
  useEffect(() => {
    if (!storeHydrated || !window.luminaBridge?.savePrefs) return;
    if (prefsSaveTimerRef.current) clearTimeout(prefsSaveTimerRef.current);
    prefsSaveTimerRef.current = window.setTimeout(() => {
      const prefs: LuminaPrefsData = {
        favoriteIds: Array.from(favoriteIds),
        hiddenIds: Array.from(hiddenIds),
        vodResumeMap,
        recentChannelIds,
        settings
      };
      window.luminaBridge?.savePrefs(prefs).catch(() => {});
    }, 500);
    return () => {
      if (prefsSaveTimerRef.current) clearTimeout(prefsSaveTimerRef.current);
    };
  }, [storeHydrated, favoriteIds, hiddenIds, vodResumeMap, recentChannelIds, settings]);

  // Throttled VOD resume position tracking (isolated in vodResumeMap)
  useEffect(() => {
    engine.setVodProgressCallback((vodId, posMs) => {
      setVodResumeMap((prev) => (prev[vodId] === posMs ? prev : { ...prev, [vodId]: posMs }));
    });
  }, [engine]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepTimer === 0) return;
    const id = window.setInterval(() => {
      setSleepRemainingSec((rem) => {
        if (rem <= 1) {
          engine.stop();
          setSleepTimer(0);
          setOverlayMode('epg_overlay');
          return 0;
        }
        return rem - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [sleepTimer, engine]);

  const channelById = useMemo(() => new Map(allChannels.map((c) => [c.id, c])), [allChannels]);
  const groups = useMemo(() => computeGroups(allChannels, favoriteIds, hiddenIds), [allChannels, favoriteIds, hiddenIds]);
  const visibleChannels = useMemo(
    () => filterGroup(allChannels, selectedGroupId, favoriteIds, hiddenIds),
    [allChannels, selectedGroupId, favoriteIds, hiddenIds]
  );
  const programsByEpgId = useMemo(() => buildEpgIndex(programs), [programs]);

  const scheduleHudAutoHide = useCallback(() => {
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => {
      if (!hudHoveredRef.current) {
        setOverlayMode((cur) => (cur === 'hud_visible' ? 'fullscreen' : cur));
      }
    }, 4000);
  }, []);

  const showHudTemporarily = useCallback(() => {
    setOverlayMode('hud_visible');
    setQuickActionSheet('none');
    scheduleHudAutoHide();
  }, [scheduleHudAutoHide]);

  const handleHudHoverChange = useCallback(
    (hovered: boolean) => {
      hudHoveredRef.current = hovered;
      if (hovered) {
        if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
      } else if (overlayMode === 'hud_visible') {
        scheduleHudAutoHide();
      }
    },
    [overlayMode, scheduleHudAutoHide]
  );

  const togglePlayPause = useCallback(() => {
    engine.togglePlayPause();
    showHudTemporarily();
  }, [engine, showHudTemporarily]);

  const stopPlayback = useCallback(() => {
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudHoveredRef.current = false;
    engine.stop();
    setQuickActionSheet('none');
    setContextMenuChannelId(null);
    if (activeVodItem) {
      const returnDest = activeVodItem.type === 'series' ? 'series' : 'movies';
      setActiveVodItem(null);
      setActiveSeriesPlayback(null);
      setSelectedRailItem(returnDest);
      setDestination(returnDest);
    } else {
      setPreviewingChannelId(null);
      setActiveChannelId(null);
      setOverlayMode('epg_overlay');
      setActiveEpgColumn('grid');
    }
    showToast('Playback stopped');
  }, [engine, activeVodItem, showToast]);

  const backToVodHub = useCallback(() => {
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudHoveredRef.current = false;
    engine.stop();
    setQuickActionSheet('none');
    setContextMenuChannelId(null);
    const returnDest = activeVodItem?.type === 'series' ? 'series' : 'movies';
    setActiveVodItem(null);
    setActiveSeriesPlayback(null);
    setSelectedRailItem(returnDest);
    setDestination(returnDest);
  }, [engine, activeVodItem]);

  // Fetch / resolve Seasons, Episodes & Air Schedule whenever a series is opened
  useEffect(() => {
    if (!selectedSeries) {
      setIsLoadingSeries(false);
      setSeriesError(null);
      return;
    }

    let cancelled = false;
    const enrichWithSchedule = (seriesObj: VodItem, baseDetails: XtreamSeriesDetails) => {
      const playlist = playlists.find((p) => p.id === seriesObj.playlistId);
      if (playlist?.type === 'demo' || scheduleFetchedIdsRef.current.has(seriesObj.id)) return;
      scheduleFetchedIdsRef.current.add(seriesObj.id);
      fetchTvmazeSeriesSchedule(seriesObj.title).then((sched) => {
        if (cancelled || !sched) return;
        const merged = mergeSeasonsWithSchedule(baseDetails.seasons, sched, seriesObj.id);
        setSeriesDetailsMap((prev) => ({
          ...prev,
          [seriesObj.id]: {
            ...baseDetails,
            ...(prev[seriesObj.id] || {}),
            seasons: merged.seasons,
            upcomingEpisodes: merged.upcomingEpisodes,
            status: sched.status,
            scheduleSummary: sched.scheduleSummary
          }
        }));
      });
    };

    if (selectedSeries.seasons && selectedSeries.seasons.length > 0) {
      const merged = mergeSeasonsWithSchedule(selectedSeries.seasons, null, selectedSeries.id);
      const baseDetails: XtreamSeriesDetails = {
        seasons: merged.seasons,
        upcomingEpisodes: merged.upcomingEpisodes
      };
      setSeriesDetailsMap((prev) => (prev[selectedSeries.id] ? prev : { ...prev, [selectedSeries.id]: baseDetails }));
      setIsLoadingSeries(false);
      setSeriesError(null);
      enrichWithSchedule(selectedSeries, baseDetails);
      return () => {
        cancelled = true;
      };
    }

    const cached = seriesDetailsMap[selectedSeries.id];
    if (seriesFetchNonce === 0 && cached) {
      setIsLoadingSeries(false);
      setSeriesError(null);
      enrichWithSchedule(selectedSeries, cached);
      return () => {
        cancelled = true;
      };
    }

    const playlist = playlists.find((p) => p.id === selectedSeries.playlistId);
    if (playlist?.type === 'xtream' && extractXtreamSeriesId(selectedSeries)) {
      setIsLoadingSeries(true);
      setSeriesError(null);
      fetchXtreamSeriesInfo(selectedSeries, playlist)
        .then((details) => {
          if (cancelled) return;
          const merged = mergeSeasonsWithSchedule(details.seasons, null, selectedSeries.id);
          const hydrated: XtreamSeriesDetails = {
            ...details,
            seasons: merged.seasons,
            upcomingEpisodes: merged.upcomingEpisodes
          };
          setSeriesDetailsMap((prev) => ({ ...prev, [selectedSeries.id]: hydrated }));
          setIsLoadingSeries(false);
          enrichWithSchedule(selectedSeries, hydrated);
        })
        .catch((err) => {
          if (cancelled) return;
          setSeriesError(err instanceof Error ? err.message : 'Failed to load series episodes.');
          setIsLoadingSeries(false);
        });
      return () => {
        cancelled = true;
      };
    }

    const fallbackSeasons = buildFallbackSeasons(selectedSeries);
    const mergedFallback = mergeSeasonsWithSchedule(fallbackSeasons, null, selectedSeries.id);
    const fallbackDetails: XtreamSeriesDetails = {
      seasons: mergedFallback.seasons,
      upcomingEpisodes: mergedFallback.upcomingEpisodes
    };
    setSeriesDetailsMap((prev) => ({
      ...prev,
      [selectedSeries.id]: fallbackDetails
    }));
    setIsLoadingSeries(false);
    setSeriesError(null);
    enrichWithSchedule(selectedSeries, fallbackDetails);
    return () => {
      cancelled = true;
    };
  }, [selectedSeries, seriesFetchNonce, playlists]);

  const playSeriesEpisode = useCallback(
    (series: VodItem, episode: VodEpisode, seasons: VodSeason[]) => {
      const epVod = buildEpisodePlaybackVod(series, episode);
      setActiveVodItem(epVod);
      setActiveSeriesPlayback({ series, seasons, episodeId: episode.id });
      setDestination('live_tv');
      engine.playVod(epVod.id, epVod.streamUrl, vodResumeMap[epVod.id] ?? 0);
      showHudTemporarily();
    },
    [engine, vodResumeMap, showHudTemporarily]
  );

  const nextSeriesEpisode = useMemo(() => {
    if (!activeSeriesPlayback) return null;
    return findNextEpisode(activeSeriesPlayback.seasons, activeSeriesPlayback.episodeId);
  }, [activeSeriesPlayback]);

  const playNextEpisode = useCallback(() => {
    if (!activeSeriesPlayback || !nextSeriesEpisode) return;
    playSeriesEpisode(activeSeriesPlayback.series, nextSeriesEpisode.episode, activeSeriesPlayback.seasons);
  }, [activeSeriesPlayback, nextSeriesEpisode, playSeriesEpisode]);

  const startPreviewChannel = useCallback(
    (ch: Channel) => {
      engine.playLive(ch.id, ch.streamUrl);
      setPreviewingChannelId(ch.id);
      setActiveChannelId(ch.id);
      setRecentChannelIds((prev) => [ch.id, ...prev.filter((id) => id !== ch.id)].slice(0, 15));
    },
    [engine]
  );

  const loadDemo = useCallback(() => {
    const now = Date.now();
    const bundle = buildDemoBundle(now);
    const nextPlaylists = [bundle.playlist];
    const nextFavs = new Set(bundle.channels.filter((c) => c.isFavorite).map((c) => c.id));
    setPlaylists(nextPlaylists);
    setAllChannels(bundle.channels);
    setPrograms(bundle.programs);
    setVodItems(bundle.vodItems);
    setFavoriteIds(nextFavs);
    setHiddenIds(new Set());
    setSelectedGroupId(GROUP_ALL);
    setStatusMessage(`Loaded ${bundle.playlist.name} (${bundle.channels.length} channels)`);
    setErrorMessage(null);
    setDestination('home');
    setOverlayMode('epg_overlay');
    setActiveEpgColumn('grid');
    setSelectedRailItem('home');
    persistCatalog(nextPlaylists, bundle.channels, bundle.programs, bundle.vodItems);
  }, [persistCatalog, startPreviewChannel]);

  const importM3u = useCallback(
    async (name: string, m3uUrl: string, epgUrl = '') => {
      const cleanUrl = m3uUrl.trim();
      if (!cleanUrl) {
        setErrorMessage('Please enter a valid M3U playlist URL.');
        return;
      }
      setIsSyncing(true);
      setErrorMessage(null);
      try {
        const text = await fetchTextAdaptive(cleanUrl);
        const playlistId = `m3u_${Date.now()}`;
        const parsed = parseM3uText(text, playlistId);
        const finalEpgUrl = epgUrl.trim() || parsed.epgUrl;
        let newPrograms: EpgProgram[] = [];
        if (finalEpgUrl) {
          try {
            const xml = await fetchTextAdaptive(finalEpgUrl);
            newPrograms = pruneProgramsWindow(parseXmltvText(xml));
          } catch {
            // Optional EPG failure shouldn't block channels
          }
        }
        const source: PlaylistSource = {
          id: playlistId,
          name: name.trim() || 'M3U Playlist',
          type: 'm3u',
          sourceUrl: cleanUrl,
          epgUrl: finalEpgUrl,
          serverUrl: '',
          username: '',
          password: '',
          channelCount: parsed.channels.length,
          vodCount: parsed.vodItems.length,
          lastSyncedEpochMs: Date.now()
        };
        const nextPlaylists = [...playlists, source];
        const nextChannels = [...allChannels, ...parsed.channels];
        const nextVod = [...vodItems, ...parsed.vodItems];
        const nextPrograms = newPrograms.length ? pruneProgramsWindow([...programs, ...newPrograms]) : programs;

        setPlaylists(nextPlaylists);
        setAllChannels(nextChannels);
        setVodItems(nextVod);
        if (newPrograms.length) setPrograms(nextPrograms);

        setDestination('home');
        setOverlayMode('epg_overlay');
        setSelectedRailItem('home');
        setStatusMessage(`Imported ${source.name} (${source.channelCount} channels)`);
        showToast(`Imported ${source.channelCount} channels`);
        persistCatalog(nextPlaylists, nextChannels, nextPrograms, nextVod);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to import M3U playlist.');
      } finally {
        setIsSyncing(false);
      }
    },
    [playlists, allChannels, vodItems, programs, persistCatalog, showToast, startPreviewChannel]
  );

  const importXtream = useCallback(
    async (name: string, serverUrl: string, username: string, password: string) => {
      if (!serverUrl.trim() || !username.trim() || !password) {
        setErrorMessage('Server URL, Username, and Password are required.');
        return;
      }
      setIsSyncing(true);
      setErrorMessage(null);
      try {
        const playlistId = `xt_${Date.now()}`;
        const bundle = await fetchXtreamBundle(playlistId, serverUrl, username, password);
        let newPrograms: EpgProgram[] = [];
        try {
          const xml = await fetchTextAdaptive(bundle.xmltvUrl);
          newPrograms = pruneProgramsWindow(parseXmltvText(xml));
        } catch {
          // Optional XMLTV fallback
        }
        const source: PlaylistSource = {
          id: playlistId,
          name: name.trim() || 'Xtream IPTV',
          type: 'xtream',
          sourceUrl: '',
          epgUrl: bundle.xmltvUrl,
          serverUrl: serverUrl.trim(),
          username: username.trim(),
          password,
          channelCount: bundle.channels.length,
          vodCount: bundle.vodItems.length,
          lastSyncedEpochMs: Date.now()
        };
        const nextPlaylists = [...playlists, source];
        const nextChannels = [...allChannels, ...bundle.channels];
        const nextVod = [...vodItems, ...bundle.vodItems];
        const nextPrograms = newPrograms.length ? pruneProgramsWindow([...programs, ...newPrograms]) : programs;

        setPlaylists(nextPlaylists);
        setAllChannels(nextChannels);
        setVodItems(nextVod);
        if (newPrograms.length) setPrograms(nextPrograms);

        setDestination('home');
        setOverlayMode('epg_overlay');
        setSelectedRailItem('home');
        setStatusMessage(`Connected ${source.name} (${source.channelCount} channels)`);
        showToast(`Connected ${source.channelCount} channels`);
        persistCatalog(nextPlaylists, nextChannels, nextPrograms, nextVod);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Xtream connection failed.');
      } finally {
        setIsSyncing(false);
      }
    },
    [playlists, allChannels, vodItems, programs, persistCatalog, showToast, startPreviewChannel]
  );

  const handleRemoteSubmission = useCallback(
    (sub: OnboardingSubmission) => {
      if (sub.mode === 'xtream') {
        importXtream(sub.name, sub.serverUrl || '', sub.username || '', sub.password || '');
      } else {
        importM3u(sub.name, sub.m3uUrl || '', sub.epgUrl || '');
      }
    },
    [importM3u, importXtream]
  );

  const refreshAllEpg = useCallback(async () => {
    showToast('Syncing EPG guide…');
    let synced = 0;
    let updatedPrograms = programs;
    for (const pl of playlists) {
      if (pl.type === 'demo') {
        const b = buildDemoBundle(Date.now());
        updatedPrograms = pruneProgramsWindow([...updatedPrograms.filter((p) => !p.id.startsWith('ch_')), ...b.programs]);
        synced += b.programs.length;
      } else if (pl.epgUrl) {
        try {
          const xml = await fetchTextAdaptive(pl.epgUrl);
          const parsed = pruneProgramsWindow(parseXmltvText(xml));
          if (parsed.length) {
            updatedPrograms = pruneProgramsWindow([...updatedPrograms, ...parsed]);
            synced += parsed.length;
          }
        } catch {
          // skip failed source
        }
      }
    }
    setPrograms(updatedPrograms);
    persistCatalog(playlists, allChannels, updatedPrograms, vodItems);
    showToast(`Synced ${synced} EPG programs`);
  }, [playlists, allChannels, programs, vodItems, persistCatalog, showToast]);

  const handleChannelClickInEpg = useCallback(
    (ch: Channel) => {
      if (previewingChannelId === ch.id && activeChannelId === ch.id) {
        setOverlayMode('fullscreen');
        setActiveVodItem(null);
        setQuickActionSheet('none');
        setContextMenuChannelId(null);
        engine.playLive(ch.id, ch.streamUrl);
      } else {
        startPreviewChannel(ch);
      }
    },
    [previewingChannelId, activeChannelId, engine, startPreviewChannel]
  );

  const surfChannel = useCallback(
    (delta: number) => {
      const list = visibleChannels.length
        ? visibleChannels
        : allChannels.filter((c) => !hiddenIds.has(c.id) && !c.isHidden);
      if (!list.length) return;
      const idx = list.findIndex((c) => c.id === activeChannelId);
      const next = idx === -1 ? 0 : (((idx + delta) % list.length) + list.length) % list.length;
      startPreviewChannel(list[next]);
      showHudTemporarily();
    },
    [visibleChannels, allChannels, hiddenIds, activeChannelId, startPreviewChannel, showHudTemporarily]
  );

  const handleBack = useCallback(() => {
    menuAudio.play('back');
    if (destination === 'onboarding') {
      if (playlists.length) {
        setDestination('live_tv');
        setOverlayMode('epg_overlay');
      } else {
        window.luminaBridge?.exitApp();
      }
      return;
    }

    if (destination === 'series' && selectedSeries) {
      setSelectedSeries(null);
      return;
    }

    if (destination === 'home') {
      const now = Date.now();
      if (lastBackRailRef.current >= 0 && now - lastBackRailRef.current <= 2000) {
        window.luminaBridge?.exitApp();
      } else {
        lastBackRailRef.current = now;
        showToast('Press Escape again to exit FluxTV');
      }
      return;
    }

    if (destination !== 'live_tv') {
      if (playlists.length) {
        setDestination('home');
        setSelectedRailItem('home');
      } else {
        setDestination('onboarding');
      }
      return;
    }

    if (overlayMode === 'quick_actions') {
      if (quickActionSheet !== 'none') setQuickActionSheet('none');
      else setOverlayMode('fullscreen');
      return;
    }
    if (overlayMode === 'hud_visible' || overlayMode === 'recent_strip') {
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
      setOverlayMode('fullscreen');
      return;
    }
    if (overlayMode === 'fullscreen') {
      if (activeVodItem) {
        if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
        engine.stop();
        const returnDest = activeVodItem.type === 'series' ? 'series' : 'movies';
        setActiveVodItem(null);
        setActiveSeriesPlayback(null);
        setSelectedRailItem(returnDest);
        setDestination(returnDest);
      } else {
        setOverlayMode('epg_overlay');
        setActiveEpgColumn('grid');
      }
      return;
    }

    if (contextMenuChannelId) {
      setContextMenuChannelId(null);
      return;
    }
    if (activeEpgColumn === 'grid') {
      setActiveEpgColumn('groups');
      const el = document.querySelector(`[data-group-id="${selectedGroupId}"]`) as HTMLElement | null;
      el?.focus();
    } else if (activeEpgColumn === 'groups') {
      setActiveEpgColumn('rail');
      const el = document.querySelector(`[data-rail-item="${selectedRailItem}"]`) as HTMLElement | null;
      el?.focus();
    } else {
      const now = Date.now();
      if (lastBackRailRef.current >= 0 && now - lastBackRailRef.current <= 2000) {
        window.luminaBridge?.exitApp();
      } else {
        lastBackRailRef.current = now;
        if (activeChannelId) setOverlayMode('fullscreen');
        showToast('Press Escape again to exit FluxTV');
      }
    }
  }, [
    destination,
    playlists.length,
    selectedSeries,
    overlayMode,
    quickActionSheet,
    activeVodItem,
    engine,
    contextMenuChannelId,
    activeEpgColumn,
    selectedGroupId,
    selectedRailItem,
    activeChannelId,
    showToast
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.key === 'F11') {
        e.preventDefault();
        window.luminaBridge?.toggleFullscreen();
        return;
      }

      if (e.key === 'Escape' || (e.key === 'Backspace' && !isTyping)) {
        e.preventDefault();
        handleBack();
        return;
      }

      if (!isTyping) {
        if (e.key === 'AudioVolumeUp' || e.key === '+' || e.key === '=') {
          e.preventDefault();
          engine.adjustVolume(0.1);
          showToast(`Volume: ${Math.round(engine.getSnapshot().volume * 100)}%`);
          return;
        }
        if (e.key === 'AudioVolumeDown' || e.key === '-') {
          e.preventDefault();
          engine.adjustVolume(-0.1);
          showToast(`Volume: ${Math.round(engine.getSnapshot().volume * 100)}%`);
          return;
        }
        if (e.key === 'AudioVolumeMute' || e.key === 'u' || e.key === 'U') {
          e.preventDefault();
          engine.toggleMute();
          const s = engine.getSnapshot();
          showToast(s.muted ? 'Audio Muted' : `Volume: ${Math.round(s.volume * 100)}%`);
          return;
        }
      }

      if (isTyping || destination !== 'live_tv' || overlayMode === 'epg_overlay') return;

      if (e.key === 'm' || e.key === 'M' || e.key === 'ContextMenu') {
        e.preventDefault();
        setOverlayMode('quick_actions');
        setQuickActionSheet('none');
        return;
      }

      if (overlayMode === 'fullscreen' || overlayMode === 'hud_visible') {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (!activeVodItem) surfChannel(-1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (!activeVodItem) surfChannel(+1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (activeVodItem) {
            engine.seekRelative(-15_000);
            showHudTemporarily();
          } else {
            setOverlayMode('epg_overlay');
            setActiveEpgColumn('grid');
          }
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (activeVodItem) {
            engine.seekRelative(15_000);
            showHudTemporarily();
          } else {
            setOverlayMode('recent_strip');
          }
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (activeVodItem) {
            engine.togglePlayPause();
            showHudTemporarily();
          } else if (overlayMode === 'hud_visible') {
            if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
            setOverlayMode('fullscreen');
          } else {
            showHudTemporarily();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [destination, overlayMode, activeVodItem, handleBack, surfChannel, engine, showHudTemporarily, showToast]);

  const selectRailItem = useCallback(
    (item: RailItem) => {
      setSelectedRailItem(item);
      setSelectedSeries(null);
      if (item !== 'live_tv' && item !== 'favorites') {
        if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
        hudHoveredRef.current = false;
        engine.stop();
        setActiveVodItem(null);
        setActiveSeriesPlayback(null);
        setPreviewingChannelId(null);
        setActiveChannelId(null);
        setQuickActionSheet('none');
      }
      switch (item) {
        case 'home':
          setDestination('home');
          break;
        case 'search':
          setDestination('search');
          break;
        case 'favorites':
          setSelectedGroupId(GROUP_FAV);
          setDestination('live_tv');
          setOverlayMode('epg_overlay');
          setActiveEpgColumn('grid');
          break;
        case 'live_tv':
          setDestination('live_tv');
          setOverlayMode('epg_overlay');
          setActiveEpgColumn('grid');
          setActiveVodItem(null);
          break;
        case 'movies':
          setDestination('movies');
          break;
        case 'series':
          setDestination('series');
          break;
        case 'qr_setup':
          setDestination('qr_setup');
          break;
        case 'settings':
          setDestination('settings');
          break;
      }
    },
    [engine]
  );

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setContextMenuChannelId(null);
  }, []);

  const hideChannel = useCallback((id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    setContextMenuChannelId(null);
  }, []);

  const watchFullScreen = useCallback(
    (ch: Channel) => {
      startPreviewChannel(ch);
      setDestination('live_tv');
      setActiveVodItem(null);
      setContextMenuChannelId(null);
      showHudTemporarily();
    },
    [startPreviewChannel, showHudTemporarily]
  );

  const cycleAspectRatio = useCallback(() => {
    const order: AspectRatioMode[] = ['fit', 'fill', 'stretch_16_9', 'zoom_4_3'];
    const next = order[(order.indexOf(snapshot.aspectRatioMode) + 1) % order.length];
    engine.setAspectRatio(next);
    showToast(`Aspect Ratio: ${next.toUpperCase()}`);
  }, [snapshot.aspectRatioMode, engine, showToast]);

  const cycleSleepTimer = useCallback(() => {
    const order: SleepTimerOption[] = [0, 15, 30, 60, 90];
    const next = order[(order.indexOf(sleepTimer) + 1) % order.length];
    setSleepTimer(next);
    setSleepRemainingSec(next * 60);
    showToast(next === 0 ? 'Sleep Timer Off' : `Sleep Timer: ${next}m`);
  }, [sleepTimer, showToast]);

  return (
    <div
      style={{ width: '100vw', height: '100vh', position: 'relative' }}
      onClickCapture={(e) => {
        const el = e.target as HTMLElement | null;
        if (el?.closest('button, .lumina-focusable')) {
          menuAudio.play('select');
        }
      }}
      onFocusCapture={(e) => {
        const el = e.target as HTMLElement | null;
        if (el?.matches('button, .lumina-focusable')) {
          menuAudio.play('focus');
        }
      }}
    >
      {(destination === 'onboarding' || destination === 'qr_setup') && (
        <OnboardingScreen
          showLeftRail={destination === 'qr_setup' && playlists.length > 0}
          selectedRailItem="qr_setup"
          onSelectRailItem={selectRailItem}
          isSyncing={isSyncing}
          statusMessage={statusMessage}
          errorMessage={errorMessage}
          onLoadDemo={loadDemo}
          onAddM3u={importM3u}
          onAddXtream={importXtream}
          onRemoteSubmission={handleRemoteSubmission}
        />
      )}

      {destination === 'home' && (
        <HomeScreen
          allChannels={allChannels}
          channelById={channelById}
          hiddenIds={hiddenIds}
          favoriteIds={favoriteIds}
          recentChannelIds={recentChannelIds}
          programsByEpgId={programsByEpgId}
          moviesCount={vodItems.filter((v) => v.type === 'movie').length}
          seriesCount={vodItems.filter((v) => v.type === 'series').length}
          autoClean={settings.autoCleanChannelNames}
          clockEpochMs={clockEpochMs}
          onSelectRailItem={selectRailItem}
          onWatchChannel={(ch) => {
            setSelectedRailItem('live_tv');
            watchFullScreen(ch);
          }}
          onToggleFavorite={toggleFavorite}
          onOpenSportsGuide={() => {
            const sportsGroup =
              groups.find((g) => /\b(nba|basketball)\b/i.test(g.title)) ||
              groups.find((g) => /\bsports?\b/i.test(g.title));
            setSelectedGroupId(sportsGroup ? sportsGroup.id : GROUP_ALL);
            setSelectedRailItem('live_tv');
            setDestination('live_tv');
            setOverlayMode('epg_overlay');
            setActiveEpgColumn('grid');
          }}
        />
      )}

      {destination === 'live_tv' && (
        <LiveTvScreen
          engine={engine}
          snapshot={snapshot}
          overlayMode={overlayMode}
          activeEpgColumn={activeEpgColumn}
          selectedRailItem={selectedRailItem}
          groups={groups}
          selectedGroupId={selectedGroupId}
          visibleChannels={visibleChannels}
          allChannels={allChannels}
          channelById={channelById}
          favoriteIds={favoriteIds}
          hiddenIds={hiddenIds}
          previewingChannelId={previewingChannelId}
          activeChannelId={activeChannelId}
          programsByEpgId={programsByEpgId}
          recentChannelIds={recentChannelIds}
          activeVodItem={activeVodItem}
          contextMenuChannelId={contextMenuChannelId}
          quickActionSheet={quickActionSheet}
          sleepTimer={sleepTimer}
          sleepRemainingSec={sleepRemainingSec}
          settings={settings}
          clockEpochMs={clockEpochMs}
          onSelectRailItem={selectRailItem}
          onSelectGroup={setSelectedGroupId}
          onEpgColumnFocus={setActiveEpgColumn}
          onChannelClickInEpg={handleChannelClickInEpg}
          onOpenContextMenu={setContextMenuChannelId}
          onDismissContextMenu={() => setContextMenuChannelId(null)}
          onToggleFavorite={toggleFavorite}
          onHideChannel={hideChannel}
          onWatchFullScreen={watchFullScreen}
          onCycleAspectRatio={cycleAspectRatio}
          onCycleSleepTimer={cycleSleepTimer}
          onToggleQuickSheet={(s) => setQuickActionSheet((cur) => (cur === s ? 'none' : s))}
          onTogglePlayPause={togglePlayPause}
          onStopPlayback={stopPlayback}
          onWakeHud={showHudTemporarily}
          onOpenQuickActions={() => {
            if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
            setOverlayMode('quick_actions');
            setQuickActionSheet('none');
          }}
          onHudHoverChange={handleHudHoverChange}
          nextEpisodeLabel={
            nextSeriesEpisode
              ? `S${padTwo(nextSeriesEpisode.seasonNumber)}E${padTwo(nextSeriesEpisode.episode.episodeNumber)}`
              : null
          }
          onPlayNextEpisode={nextSeriesEpisode ? playNextEpisode : undefined}
          activeVodFavoriteId={activeSeriesPlayback?.series.id || activeVodItem?.id || null}
          onBackToVod={backToVodHub}
          onOpenGuide={() => {
            if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
            setOverlayMode('epg_overlay');
            setActiveEpgColumn('grid');
          }}
          onRefreshEpg={refreshAllEpg}
        />
      )}

      {(destination === 'movies' || destination === 'series') && (
        <VodHubScreen
          vodType={destination === 'series' ? 'series' : 'movie'}
          allVodItems={vodItems}
          vodResumeMap={vodResumeMap}
          favoriteIds={favoriteIds}
          selectedRailItem={destination === 'series' ? 'series' : 'movies'}
          selectedSeries={selectedSeries}
          seriesSeasons={
            selectedSeries
              ? seriesDetailsMap[selectedSeries.id]?.seasons || selectedSeries.seasons || []
              : []
          }
          seriesDetailsMeta={selectedSeries ? seriesDetailsMap[selectedSeries.id] || null : null}
          clockEpochMs={clockEpochMs}
          isLoadingSeries={isLoadingSeries}
          seriesError={seriesError}
          onSelectRailItem={selectRailItem}
          onPlayVod={(vod) => {
            setActiveSeriesPlayback(null);
            setActiveVodItem(vod);
            setDestination('live_tv');
            engine.playVod(vod.id, vod.streamUrl, vodResumeMap[vod.id] ?? vod.resumePositionMs);
            showHudTemporarily();
          }}
          onToggleFavorite={toggleFavorite}
          onOpenSeries={(series) => {
            setSeriesFetchNonce(0);
            setSelectedSeries(series);
          }}
          onCloseSeries={() => setSelectedSeries(null)}
          onRetrySeries={() => {
            if (selectedSeries) scheduleFetchedIdsRef.current.delete(selectedSeries.id);
            setSeriesFetchNonce((n) => n + 1);
          }}
          onPlayEpisode={playSeriesEpisode}
        />
      )}

      {destination === 'search' && (
        <SearchScreen
          query={searchQuery}
          channels={allChannels}
          hiddenIds={hiddenIds}
          vodItems={vodItems}
          autoClean={settings.autoCleanChannelNames}
          onQueryChange={setSearchQuery}
          onSelectRailItem={selectRailItem}
          onSelectChannel={watchFullScreen}
          onSelectVod={(vod) => {
            if (vod.type === 'series') {
              setSeriesFetchNonce(0);
              setSelectedSeries(vod);
              setSelectedRailItem('series');
              setDestination('series');
            } else {
              setActiveSeriesPlayback(null);
              setActiveVodItem(vod);
              setDestination('live_tv');
              engine.playVod(vod.id, vod.streamUrl, vodResumeMap[vod.id] ?? vod.resumePositionMs);
              showHudTemporarily();
            }
          }}
        />
      )}

      {destination === 'settings' && (
        <SettingsScreen
          settings={settings}
          playlists={playlists}
          onSelectRailItem={selectRailItem}
          onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onOpenQrSetup={() => selectRailItem('qr_setup')}
          onRefreshEpg={refreshAllEpg}
          onLoadDemo={loadDemo}
          onUnhideAll={() => {
            setHiddenIds(new Set());
            showToast('Restored hidden channels');
          }}
          onDeletePlaylist={(pid) => {
            const remPl = playlists.filter((p) => p.id !== pid);
            const remCh = allChannels.filter((c) => c.playlistId !== pid);
            const remVod = vodItems.filter((v) => v.playlistId !== pid);
            setPlaylists(remPl);
            setAllChannels(remCh);
            setVodItems(remVod);
            persistCatalog(remPl, remCh, programs, remVod);
            if (!remPl.length) {
              engine.stop();
              setPreviewingChannelId(null);
              setActiveChannelId(null);
              setDestination('onboarding');
            }
          }}
        />
      )}

      {toast && (
        <div
          className="lumina-pill-glass"
          style={{
            position: 'absolute',
            top: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            padding: '10px 20px',
            borderRadius: 999,
            fontSize: 14,
            fontWeight: 600
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
