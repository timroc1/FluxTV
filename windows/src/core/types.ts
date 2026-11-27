export type VisualPreset = 'modern_glass' | 'classic_guide' | 'compact_grid';
export type AspectRatioMode = 'fit' | 'fill' | 'stretch_16_9' | 'zoom_4_3';
export type DecoderMode = 'hardware' | 'software';
export type BufferSizePreset = 'low_latency' | 'balanced' | 'high' | 'ultra';
export type SleepTimerOption = 0 | 15 | 30 | 60 | 90;
export type MenuAudioVolume = 'low' | 'medium' | 'high';
export type VodType = 'movie' | 'series';
export type PlaylistType = 'demo' | 'm3u' | 'xtream';
export type QualityBadge = '4K' | 'HDR' | 'FHD' | 'HD' | 'SD' | '60fps' | '50fps' | '5.1' | 'ATMOS' | 'HEVC' | 'AV1';

export type MainDestination = 'home' | 'onboarding' | 'live_tv' | 'movies' | 'series' | 'search' | 'qr_setup' | 'settings';
export type LiveOverlayMode = 'fullscreen' | 'hud_visible' | 'epg_overlay' | 'recent_strip' | 'quick_actions';
export type EpgColumn = 'rail' | 'groups' | 'grid';
export type RailItem = 'home' | 'search' | 'favorites' | 'live_tv' | 'movies' | 'series' | 'qr_setup' | 'settings';
export type QuickActionSheet = 'none' | 'audio_subtitles' | 'stream_info';

export interface Channel {
  id: string;
  playlistId: string;
  number: number;
  rawName: string;
  groupTitle: string;
  streamUrl: string;
  logoUrl: string;
  epgChannelId: string;
  isFavorite: boolean;
  isHidden: boolean;
}

export interface ChannelGroup {
  id: string;
  title: string;
  channelCount: number;
  isSpecial: boolean;
}

export interface EpgProgram {
  id: string;
  epgChannelId: string;
  title: string;
  description: string;
  startTimeEpochMs: number;
  endTimeEpochMs: number;
  category: string;
}

export interface VodEpisode {
  id: string;
  episodeNumber: number;
  seasonNumber: number;
  title: string;
  synopsis: string;
  durationLabel: string;
  durationMs: number;
  thumbnailUrl: string;
  streamUrl: string;
  rating?: string;
  releaseDate?: string;
  releaseTime?: string;
  releaseEpochMs?: number;
  isUpcoming?: boolean;
}

export interface VodSeason {
  seasonNumber: number;
  name: string;
  overview?: string;
  posterUrl?: string;
  episodes: VodEpisode[];
}

export interface VodItem {
  id: string;
  playlistId: string;
  title: string;
  type: VodType;
  genre: string;
  year: number;
  rating: string;
  durationLabel: string;
  durationMs: number;
  synopsis: string;
  posterUrl: string;
  streamUrl: string;
  addedEpochMs: number;
  resumePositionMs: number;
  accentColorHex: string;
  seriesId?: string;
  seasons?: VodSeason[];
}

export interface PlaylistSource {
  id: string;
  name: string;
  type: PlaylistType;
  sourceUrl: string;
  epgUrl: string;
  serverUrl: string;
  username: string;
  password: string;
  channelCount: number;
  vodCount: number;
  lastSyncedEpochMs: number;
}

export interface UserSettings {
  visualPreset: VisualPreset;
  autoCleanChannelNames: boolean;
  bufferSize: BufferSizePreset;
  decoderMode: DecoderMode;
  frameRateMatching: boolean;
  epgRefreshIntervalHours: number;
  menuAudioEnabled: boolean;
  menuAudioVolume: MenuAudioVolume;
  previewAudioEnabled: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  visualPreset: 'modern_glass',
  autoCleanChannelNames: true,
  bufferSize: 'balanced',
  decoderMode: 'hardware',
  frameRateMatching: true,
  epgRefreshIntervalHours: 12,
  menuAudioEnabled: true,
  menuAudioVolume: 'medium',
  previewAudioEnabled: true
};

export interface StreamInfo {
  resolution: string;
  fps: string;
  videoCodec: string;
  audioCodec: string;
  bitrateKbps: number;
  decoder: string;
  isBuffering: boolean;
  errorMessage: string | null;
}

export interface TrackOption {
  id: string;
  index: number;
  label: string;
  language: string;
  isSelected: boolean;
}

export interface PlaybackSnapshot {
  loadedStreamId: string | null;
  loadedStreamUrl: string | null;
  isVod: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  positionMs: number;
  durationMs: number;
  aspectRatioMode: AspectRatioMode;
  volume: number;
  muted: boolean;
  streamInfo: StreamInfo;
  audioTracks: TrackOption[];
  subtitleTracks: TrackOption[];
  audioCompatibilityMode: boolean;
  audioProxyAvailable: boolean;
  audioSyncOffsetMs: number;
  errorMessage: string | null;
}

export interface OnboardingSubmission {
  mode: 'm3u' | 'xtream';
  name: string;
  m3uUrl?: string;
  epgUrl?: string;
  serverUrl?: string;
  username?: string;
  password?: string;
}

export interface LuminaPrefsData {
  favoriteIds: string[];
  hiddenIds: string[];
  vodResumeMap: Record<string, number>;
  recentChannelIds: string[];
  settings: UserSettings;
}

export interface LuminaCatalogData {
  playlists: PlaylistSource[];
  channels: Channel[];
  programs: EpgProgram[];
  vodItems: VodItem[];
}

export interface LuminaStoreData extends LuminaCatalogData {
  recentChannelIds: string[];
  settings: UserSettings;
  favoriteIds?: string[];
  hiddenIds?: string[];
  vodResumeMap?: Record<string, number>;
}

declare global {
  interface Window {
    luminaBridge?: {
      isElectron: boolean;
      fetchRemoteText: (url: string) => Promise<string>;
      loadStore: () => Promise<LuminaStoreData | null>;
      savePrefs: (prefs: LuminaPrefsData) => Promise<boolean>;
      saveCatalog: (catalog: LuminaCatalogData) => Promise<boolean>;
      saveStore?: (data: LuminaStoreData) => Promise<boolean>;
      startOnboardingServer: () => Promise<{ url: string; qrDataUrl: string; port: number }>;
      stopOnboardingServer: () => Promise<boolean>;
      onOnboardingSubmission: (cb: (payload: OnboardingSubmission) => void) => () => void;
      toggleFullscreen: () => Promise<boolean>;
      exitApp: () => Promise<void>;
      getMediaProxyUrl?: () => Promise<string | null>;
      stopMediaProxy?: () => Promise<boolean>;
    };
  }
}
