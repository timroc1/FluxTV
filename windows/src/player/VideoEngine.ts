import Hls from 'hls.js';
import * as dashjs from 'dashjs';
import mpegts from 'mpegts.js';
import {
  AspectRatioMode,
  BufferSizePreset,
  DecoderMode,
  PlaybackSnapshot,
  TrackOption
} from '../core/types';
import {
  buildMediaProxyProbeUrl,
  buildMediaProxyStreamUrl,
  clampPlaybackPositionMs,
  computeToggleMute,
  computeVolumeUpdate,
  isIncompatibleAudioCodec,
  needsContainerRemux
} from './audioHelpers';

export {
  buildMediaProxyProbeUrl,
  buildMediaProxyStreamUrl,
  clampPlaybackPositionMs,
  isIncompatibleAudioCodec,
  needsContainerRemux
};

function bufferSecondsForPreset(preset: BufferSizePreset): number {
  switch (preset) {
    case 'low_latency':
      return 8;
    case 'balanced':
      return 15;
    case 'high':
      return 30;
    case 'ultra':
      return 50;
  }
}

interface ProbeResponse {
  durationMs: number;
  resolution: string | null;
  videoCodec: string | null;
  fps: string | null;
  audioTracks: Array<{
    index: number;
    language: string;
    codec: string;
    channels: string;
    label: string;
  }>;
}

export class VideoEngine {
  private video: HTMLVideoElement | null = null;
  private hls: Hls | null = null;
  private dash: dashjs.MediaPlayerClass | null = null;
  private tsPlayer: mpegts.Player | null = null;
  private vodPoller: number | null = null;
  private silentAudioTimer: number | null = null;
  private bufferPreset: BufferSizePreset = 'balanced';
  private decoderMode: DecoderMode = 'hardware';
  private mediaProxyBaseUrl: string | null = null;
  private previewMuted = false;
  private proxyMode = false;
  private avplayMode = false;
  private avplayPositionMs = 0;
  private avplayDurationMs = 0;
  private proxyStartOffsetSec = 0;
  private proxyAudioTrackIndex = 0;
  private audioSyncOffsetMs = 0;
  private probedDurationMs = 0;
  private pendingSeekSec: number | null = null;
  private streamSessionId = 0;
  private lastTimeUpdateEmit = 0;
  private listeners = new Set<(snap: PlaybackSnapshot) => void>();
  private onVodProgress?: (vodId: string, posMs: number, durMs: number) => void;

  public prepareCount = 0;

  private snapshot: PlaybackSnapshot = {
    loadedStreamId: null,
    loadedStreamUrl: null,
    isVod: false,
    isPlaying: false,
    isBuffering: false,
    positionMs: 0,
    durationMs: 0,
    aspectRatioMode: 'fit',
    volume: 1,
    muted: false,
    streamInfo: {
      resolution: 'Adaptive',
      fps: 'Auto',
      videoCodec: 'Auto',
      audioCodec: 'Stereo',
      bitrateKbps: 0,
      decoder: 'Hardware (GPU)',
      isBuffering: false,
      errorMessage: null
    },
    audioTracks: [{ id: 'aud_0', index: 0, label: 'Default Audio', language: 'und', isSelected: true }],
    subtitleTracks: [{ id: 'sub_off', index: -1, label: 'Off', language: '', isSelected: true }],
    audioCompatibilityMode: false,
    audioProxyAvailable: false,
    audioSyncOffsetMs: 0,
    errorMessage: null
  };

  setVodProgressCallback(cb?: (vodId: string, posMs: number, durMs: number) => void) {
    this.onVodProgress = cb;
  }

  setMediaProxyBaseUrl(url: string | null) {
    this.mediaProxyBaseUrl = url && url.trim() ? url.trim() : null;
    this.updateSnapshot({ audioProxyAvailable: Boolean(this.mediaProxyBaseUrl) });
  }

  subscribe(listener: (snap: PlaybackSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): PlaybackSnapshot {
    return this.snapshot;
  }

  attachVideoElement(videoEl: HTMLVideoElement | null) {
    if (this.video === videoEl) return;
    if (this.video) {
      this.video.onplaying = null;
      this.video.onpause = null;
      this.video.onwaiting = null;
      this.video.ontimeupdate = null;
      this.video.onseeked = null;
      this.video.onloadedmetadata = null;
      this.video.onerror = null;
    }
    this.video = videoEl;
    if (videoEl) {
      this.applyAudioProperties(videoEl);
      this.wireVideoEvents(videoEl);
      if (this.snapshot.loadedStreamId && this.snapshot.loadedStreamUrl) {
        this.loadIntoElement(
          videoEl,
          this.snapshot.loadedStreamId,
          this.snapshot.loadedStreamUrl,
          this.snapshot.isVod,
          this.snapshot.positionMs,
          this.proxyMode
        );
      }
    }
  }

  playLive(channelId: string, streamUrl: string) {
    if (
      this.snapshot.loadedStreamId === channelId &&
      this.snapshot.loadedStreamUrl === streamUrl &&
      !this.snapshot.errorMessage
    ) {
      return;
    }
    this.startStream(channelId, streamUrl, false, 0, false);
  }

  playVod(vodId: string, streamUrl: string, startPositionMs: number) {
    if (
      this.snapshot.loadedStreamId === vodId &&
      this.snapshot.loadedStreamUrl === streamUrl &&
      !this.snapshot.errorMessage
    ) {
      return;
    }
    this.startStream(vodId, streamUrl, true, startPositionMs, false);
  }

  retry() {
    if (this.snapshot.loadedStreamId && this.snapshot.loadedStreamUrl) {
      this.startStream(
        this.snapshot.loadedStreamId,
        this.snapshot.loadedStreamUrl,
        this.snapshot.isVod,
        this.snapshot.positionMs,
        this.proxyMode
      );
    }
  }

  stop() {
    this.streamSessionId += 1;
    this.probedDurationMs = 0;
    this.audioSyncOffsetMs = 0;
    this.pendingSeekSec = null;
    this.teardownEngines();
    window.luminaBridge?.stopMediaProxy?.().catch(() => {});
    this.updateSnapshot({
      loadedStreamId: null,
      loadedStreamUrl: null,
      isPlaying: false,
      isBuffering: false,
      positionMs: 0,
      durationMs: 0,
      audioCompatibilityMode: false,
      audioSyncOffsetMs: 0,
      errorMessage: null
    });
  }

  togglePlayPause() {
    if (this.avplayMode) {
      const avplay = this.getAvPlay();
      if (!avplay) return;
      try {
        const state = avplay.getState();
        if (state === 'PLAYING') {
          avplay.pause();
          this.updateSnapshot({ isPlaying: false });
        } else if (state === 'PAUSED' || state === 'READY') {
          avplay.play();
          this.updateSnapshot({ isPlaying: true, isBuffering: false });
        }
      } catch {
        // ignore AVPlay state race
      }
      return;
    }
    const v = this.video;
    if (!v) return;
    if (v.paused) {
      this.applyAudioProperties(v);
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }

  seekTo(targetMs: number) {
    if (this.avplayMode) {
      const avplay = this.getAvPlay();
      if (!avplay || !this.snapshot.isVod) return;
      const clampedMs = clampPlaybackPositionMs(targetMs, this.avplayDurationMs);
      try {
        avplay.seekTo(Math.round(clampedMs));
        this.avplayPositionMs = clampedMs;
        this.updateSnapshot({ positionMs: clampedMs });
      } catch {
        // ignore seek error on non-seekable streams
      }
      return;
    }
    const v = this.video;
    if (!v || !this.snapshot.isVod) return;
    const effectiveDur = this.getEffectiveDurationMs(v);
    const clampedMs = clampPlaybackPositionMs(targetMs, effectiveDur);

    if (this.proxyMode) {
      if (!this.snapshot.loadedStreamId || !this.snapshot.loadedStreamUrl) return;
      this.updateSnapshot({ positionMs: clampedMs });
      this.startStream(this.snapshot.loadedStreamId, this.snapshot.loadedStreamUrl, true, clampedMs, true);
      return;
    }

    if (v.readyState >= 1 && Number.isFinite(v.duration) && v.duration > 0) {
      v.currentTime = clampedMs / 1000;
    } else {
      this.pendingSeekSec = clampedMs / 1000;
    }
    this.updateSnapshot({ positionMs: clampedMs });
  }

  seekRelative(deltaMs: number) {
    if (!this.snapshot.isVod) return;
    this.seekTo(this.getCurrentPlaybackPositionMs() + deltaMs);
  }

  setAspectRatio(mode: AspectRatioMode) {
    this.updateSnapshot({ aspectRatioMode: mode });
  }

  setVolume(vol: number) {
    const next = computeVolumeUpdate(vol);
    this.updateSnapshot({ volume: next.volume, muted: next.muted });
    if (this.video) {
      this.applyAudioProperties(this.video);
    }
  }

  adjustVolume(delta: number) {
    const base = this.snapshot.muted ? 0 : this.snapshot.volume;
    this.setVolume(base + delta);
  }

  toggleMute() {
    const next = computeToggleMute(this.snapshot.muted, this.snapshot.volume);
    this.updateSnapshot({ muted: next.muted, volume: next.volume });
    if (this.video) {
      this.applyAudioProperties(this.video);
    }
  }

  setPreviewMuted(muted: boolean) {
    this.previewMuted = muted;
    if (this.video) {
      this.applyAudioProperties(this.video);
    }
  }

  adjustAudioSync(deltaMs: number) {
    const nextOffset = Math.max(-1000, Math.min(1000, Math.round(this.audioSyncOffsetMs + deltaMs)));
    if (nextOffset === this.audioSyncOffsetMs) return;
    this.audioSyncOffsetMs = nextOffset;
    this.updateSnapshot({ audioSyncOffsetMs: nextOffset });

    if (this.mediaProxyBaseUrl && this.snapshot.loadedStreamId && this.snapshot.loadedStreamUrl) {
      this.startStream(
        this.snapshot.loadedStreamId,
        this.snapshot.loadedStreamUrl,
        this.snapshot.isVod,
        this.getCurrentPlaybackPositionMs(),
        true,
        nextOffset === 0 ? 'Sync 0ms' : `Sync ${nextOffset > 0 ? '+' : ''}${nextOffset}ms`
      );
    }
  }

  resetAudioSync() {
    if (this.audioSyncOffsetMs === 0) return;
    this.adjustAudioSync(-this.audioSyncOffsetMs);
  }

  toggleAudioCompatibilityMode() {
    if (!this.mediaProxyBaseUrl || !this.snapshot.loadedStreamId || !this.snapshot.loadedStreamUrl) return;
    const nextProxy = !this.proxyMode;
    this.startStream(
      this.snapshot.loadedStreamId,
      this.snapshot.loadedStreamUrl,
      this.snapshot.isVod,
      this.getCurrentPlaybackPositionMs(),
      nextProxy
    );
  }

  enableAudioCompatibilityFallback(reason?: string) {
    if (!this.mediaProxyBaseUrl || this.proxyMode || !this.snapshot.loadedStreamId || !this.snapshot.loadedStreamUrl) {
      return;
    }
    this.startStream(
      this.snapshot.loadedStreamId,
      this.snapshot.loadedStreamUrl,
      this.snapshot.isVod,
      this.getCurrentPlaybackPositionMs(),
      true,
      reason
    );
  }

  selectAudioTrack(opt: TrackOption) {
    this.proxyAudioTrackIndex = Math.max(0, opt.index);
    if (this.hls) {
      this.hls.audioTrack = opt.index;
    }
    if (this.dash) {
      const tracks = this.dash.getTracksFor('audio');
      const target = tracks[opt.index];
      if (target) this.dash.setCurrentTrack(target);
    }
    const mediaWithTracks = this.video as
      | (HTMLVideoElement & { audioTracks?: { length: number; [idx: number]: { enabled: boolean } } })
      | null;
    if (mediaWithTracks?.audioTracks && mediaWithTracks.audioTracks.length > 0) {
      for (let i = 0; i < mediaWithTracks.audioTracks.length; i++) {
        mediaWithTracks.audioTracks[i].enabled = i === opt.index;
      }
    }

    this.updateSnapshot({
      audioTracks: this.snapshot.audioTracks.map((t) => ({ ...t, isSelected: t.id === opt.id }))
    });

    if (this.proxyMode && this.snapshot.loadedStreamId && this.snapshot.loadedStreamUrl) {
      this.startStream(
        this.snapshot.loadedStreamId,
        this.snapshot.loadedStreamUrl,
        this.snapshot.isVod,
        this.getCurrentPlaybackPositionMs(),
        true
      );
    }
  }

  selectSubtitleTrack(opt: TrackOption) {
    if (this.hls) {
      this.hls.subtitleTrack = opt.index;
    }
    if (this.video) {
      for (let i = 0; i < this.video.textTracks.length; i++) {
        this.video.textTracks[i].mode = i === opt.index ? 'showing' : 'disabled';
      }
    }
    this.updateSnapshot({
      subtitleTracks: this.snapshot.subtitleTracks.map((t) => ({ ...t, isSelected: t.id === opt.id }))
    });
  }

  applyConfig(bufferPreset: BufferSizePreset, decoderMode: DecoderMode) {
    this.bufferPreset = bufferPreset;
    this.decoderMode = decoderMode;
    this.updateSnapshot({
      streamInfo: {
        ...this.snapshot.streamInfo,
        decoder: decoderMode === 'hardware' ? 'Hardware (GPU)' : 'Software'
      }
    });
  }

  private applyAudioProperties(video: HTMLVideoElement) {
    video.volume = Math.max(0, Math.min(1, this.snapshot.volume));
    video.muted = this.snapshot.muted || this.previewMuted;
  }

  private getEffectiveDurationMs(video: HTMLVideoElement | null): number {
    const nativeMs =
      video && Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration * 1000) : 0;
    return Math.max(nativeMs, this.probedDurationMs, this.snapshot.durationMs);
  }

  private getCurrentPlaybackPositionMs(): number {
    if (!this.snapshot.isVod) return 0;
    const v = this.video;
    if (!v || !Number.isFinite(v.currentTime)) return this.snapshot.positionMs;
    const rawMs = Math.round((this.proxyStartOffsetSec + v.currentTime) * 1000);
    return clampPlaybackPositionMs(rawMs, this.getEffectiveDurationMs(v));
  }

  private startStream(
    streamId: string,
    streamUrl: string,
    isVod: boolean,
    startPositionMs: number,
    forceProxy: boolean,
    reason?: string
  ) {
    this.prepareCount++;
    const sameStream = this.snapshot.loadedStreamId === streamId && this.snapshot.loadedStreamUrl === streamUrl;
    if (!sameStream) {
      this.probedDurationMs = 0;
      this.audioSyncOffsetMs = 0;
      this.proxyAudioTrackIndex = 0;
    }

    const useProxy = Boolean(this.mediaProxyBaseUrl && (forceProxy || needsContainerRemux(streamUrl) || this.audioSyncOffsetMs !== 0));
    const preservedDuration = sameStream ? Math.max(this.probedDurationMs, this.snapshot.durationMs) : 0;

    this.updateSnapshot({
      loadedStreamId: streamId,
      loadedStreamUrl: streamUrl,
      isVod,
      isBuffering: true,
      positionMs: startPositionMs,
      durationMs: preservedDuration,
      audioCompatibilityMode: useProxy,
      audioSyncOffsetMs: this.audioSyncOffsetMs,
      errorMessage: null,
      streamInfo: {
        resolution: sameStream ? this.snapshot.streamInfo.resolution : 'Buffering…',
        fps: sameStream ? this.snapshot.streamInfo.fps : 'Auto',
        videoCodec: sameStream ? this.snapshot.streamInfo.videoCodec : 'Auto',
        audioCodec: useProxy ? (reason ? `AAC (${reason})` : 'AAC (Synced)') : 'Auto',
        bitrateKbps: sameStream ? this.snapshot.streamInfo.bitrateKbps : 0,
        decoder: this.decoderMode === 'hardware' ? 'Hardware (GPU)' : 'Software',
        isBuffering: true,
        errorMessage: null
      }
    });

    if (this.video) {
      this.loadIntoElement(this.video, streamId, streamUrl, isVod, startPositionMs, useProxy);
    }
  }

  private probeProxiedMetadata(sessionId: number, streamUrl: string) {
    if (!this.mediaProxyBaseUrl) return;
    fetch(buildMediaProxyProbeUrl(this.mediaProxyBaseUrl, streamUrl))
      .then((res) => (res.ok ? (res.json() as Promise<ProbeResponse>) : null))
      .then((data) => {
        if (!data || sessionId !== this.streamSessionId) return;
        if (data.durationMs > 0) {
          this.probedDurationMs = data.durationMs;
        }
        const probedTracks: TrackOption[] =
          Array.isArray(data.audioTracks) && data.audioTracks.length > 0
            ? data.audioTracks.map((t) => ({
                id: `aud_${t.index}`,
                index: t.index,
                label: t.label,
                language: t.language || 'und',
                isSelected: t.index === this.proxyAudioTrackIndex
              }))
            : this.snapshot.audioTracks;

        this.updateSnapshot({
          durationMs: data.durationMs > 0 ? data.durationMs : this.snapshot.durationMs,
          audioTracks: probedTracks,
          streamInfo: {
            ...this.snapshot.streamInfo,
            resolution: data.resolution || this.snapshot.streamInfo.resolution,
            videoCodec: data.videoCodec || this.snapshot.streamInfo.videoCodec,
            fps: data.fps || this.snapshot.streamInfo.fps
          }
        });
      })
      .catch(() => {});
  }

  private loadIntoElement(
    video: HTMLVideoElement,
    streamId: string,
    streamUrl: string,
    isVod: boolean,
    startPositionMs: number,
    forceProxy = false
  ) {
    this.streamSessionId += 1;
    const sessionId = this.streamSessionId;
    this.teardownEngines();
    this.applyAudioProperties(video);

    const path = streamUrl.toLowerCase().split('?')[0];
    const avplay = this.getAvPlay();
    const shouldUseAvPlay = Boolean(
      avplay &&
        (isVod || needsContainerRemux(streamUrl) || path.endsWith('.ts') || path.endsWith('.mp4'))
    );

    if (shouldUseAvPlay && avplay) {
      this.loadWithAvPlay(avplay, streamId, streamUrl, isVod, startPositionMs, sessionId);
      return;
    }

    const shouldProxy = Boolean(
      this.mediaProxyBaseUrl && (forceProxy || needsContainerRemux(streamUrl) || this.audioSyncOffsetMs !== 0)
    );

    if (shouldProxy && this.mediaProxyBaseUrl) {
      this.proxyMode = true;
      this.proxyStartOffsetSec = isVod ? Math.max(0, startPositionMs / 1000) : 0;
      const proxyUrl = buildMediaProxyStreamUrl(this.mediaProxyBaseUrl, streamUrl, {
        isLive: !isVod,
        startSec: this.proxyStartOffsetSec,
        audioTrack: this.proxyAudioTrackIndex,
        transcodeVideo: path.endsWith('.avi'),
        audioDelayMs: this.audioSyncOffsetMs
      });
      video.src = proxyUrl;
      this.applyAudioProperties(video);
      video.play().catch(() => {});
      this.updateSnapshot({
        audioCompatibilityMode: true,
        streamInfo: {
          ...this.snapshot.streamInfo,
          audioCodec:
            this.audioSyncOffsetMs !== 0
              ? `AAC (${this.audioSyncOffsetMs > 0 ? '+' : ''}${this.audioSyncOffsetMs}ms)`
              : 'AAC (Synced)'
        }
      });

      if (isVod && this.probedDurationMs === 0) {
        this.probeProxiedMetadata(sessionId, streamUrl);
      }
    } else if (path.endsWith('.m3u8') && Hls.isSupported()) {
      const maxBuf = bufferSecondsForPreset(this.bufferPreset);
      const hls = new Hls({
        enableWorker: typeof window === 'undefined' ? true : !window.tizen,
        lowLatencyMode: this.bufferPreset === 'low_latency',
        maxBufferLength: maxBuf,
        maxMaxBufferLength: maxBuf * 2,
        maxAudioFramesDrift: 1,
        maxBufferHole: 0.3
      });
      this.hls = hls;
      hls.loadSource(streamUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
        if (sessionId !== this.streamSessionId || this.video !== video) return;
        const levelCodecs = (data.levels || []).map((l) => `${l.audioCodec || ''} ${l.codecSet || ''}`).join(' ');
        const trackCodecs = (hls.audioTracks || []).map((t) => `${t.audioCodec || ''}`).join(' ');
        if (this.mediaProxyBaseUrl && isIncompatibleAudioCodec(`${levelCodecs} ${trackCodecs}`)) {
          this.enableAudioCompatibilityFallback('AC-3/DTS -> AAC');
          return;
        }

        if (isVod && startPositionMs > 0) {
          if (video.readyState >= 1) {
            video.currentTime = startPositionMs / 1000;
          } else {
            this.pendingSeekSec = startPositionMs / 1000;
          }
        }
        this.applyAudioProperties(video);
        video.play().catch(() => {});
        const topLevel = data.levels?.[hls.currentLevel >= 0 ? hls.currentLevel : 0];
        this.updateSnapshot({
          streamInfo: {
            ...this.snapshot.streamInfo,
            resolution: topLevel?.width ? `${topLevel.width}x${topLevel.height}` : this.snapshot.streamInfo.resolution,
            fps: topLevel?.frameRate ? `${Math.round(topLevel.frameRate)} fps` : '60 fps',
            videoCodec: topLevel?.videoCodec?.includes('hev') || topLevel?.videoCodec?.includes('hvc') ? 'HEVC' : 'H.264',
            audioCodec: topLevel?.audioCodec || 'AAC',
            bitrateKbps: topLevel?.bitrate ? Math.round(topLevel.bitrate / 1000) : 0
          }
        });
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
        const lvl = hls.levels[data.level];
        if (lvl) {
          this.updateSnapshot({
            streamInfo: {
              ...this.snapshot.streamInfo,
              resolution: lvl.width ? `${lvl.width}x${lvl.height}` : this.snapshot.streamInfo.resolution,
              fps: lvl.frameRate ? `${Math.round(lvl.frameRate)} fps` : this.snapshot.streamInfo.fps,
              bitrateKbps: lvl.bitrate ? Math.round(lvl.bitrate / 1000) : this.snapshot.streamInfo.bitrateKbps
            }
          });
        }
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_e, data) => {
        const tracks: TrackOption[] = data.audioTracks.map((t, idx) => ({
          id: `aud_${idx}`,
          index: idx,
          label: t.name || t.lang?.toUpperCase() || `Audio ${idx + 1}`,
          language: t.lang || 'und',
          isSelected: idx === hls.audioTrack
        }));
        if (tracks.length > 0) this.updateSnapshot({ audioTracks: tracks });
      });

      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_e, data) => {
        const tracks: TrackOption[] = [
          { id: 'sub_off', index: -1, label: 'Off', language: '', isSelected: hls.subtitleTrack === -1 },
          ...data.subtitleTracks.map((t, idx) => ({
            id: `sub_${idx}`,
            index: idx,
            label: t.name || t.lang?.toUpperCase() || `Subtitle ${idx + 1}`,
            language: t.lang || 'und',
            isSelected: idx === hls.subtitleTrack
          }))
        ];
        this.updateSnapshot({ subtitleTracks: tracks });
      });

      hls.on(Hls.Events.ERROR, (_e, data) => {
        const codecError =
          data.details === Hls.ErrorDetails.BUFFER_ADD_CODEC_ERROR ||
          data.details === Hls.ErrorDetails.BUFFER_INCOMPATIBLE_CODECS_ERROR ||
          data.details === Hls.ErrorDetails.AUDIO_TRACK_LOAD_ERROR;
        if ((codecError || data.fatal) && this.mediaProxyBaseUrl && !this.proxyMode) {
          this.enableAudioCompatibilityFallback('AAC Fallback');
          return;
        }
        if (data.fatal) {
          this.updateSnapshot({
            isPlaying: false,
            isBuffering: false,
            errorMessage: `HLS stream error (${data.details})`,
            streamInfo: { ...this.snapshot.streamInfo, isBuffering: false, errorMessage: data.details }
          });
        }
      });
    } else if (path.endsWith('.mpd')) {
      const dash = dashjs.MediaPlayer().create();
      this.dash = dash;
      dash.initialize(video, streamUrl, true);
      if (isVod && startPositionMs > 0) {
        this.pendingSeekSec = startPositionMs / 1000;
      }
      this.applyAudioProperties(video);
      dash.on(dashjs.MediaPlayer.events.ERROR, () => {
        if (this.mediaProxyBaseUrl && !this.proxyMode) {
          this.enableAudioCompatibilityFallback('DASH -> AAC');
          return;
        }
        this.updateSnapshot({
          isPlaying: false,
          isBuffering: false,
          errorMessage: 'DASH playback failed'
        });
      });
    } else if (path.endsWith('.ts') && mpegts.isSupported()) {
      const player = mpegts.createPlayer({ type: 'mpegts', isLive: !isVod, url: streamUrl });
      this.tsPlayer = player;
      player.attachMediaElement(video);
      player.load();
      this.applyAudioProperties(video);
      video.play().catch(() => {});
      player.on(mpegts.Events.ERROR, (_t, detail) => {
        if (this.mediaProxyBaseUrl && !this.proxyMode) {
          this.enableAudioCompatibilityFallback('TS -> AAC');
          return;
        }
        this.updateSnapshot({
          isPlaying: false,
          isBuffering: false,
          errorMessage: `MPEG-TS error (${String(detail)})`
        });
      });
    } else {
      video.src = streamUrl;
      video.load();
      if (isVod && startPositionMs > 0) {
        this.pendingSeekSec = startPositionMs / 1000;
      }
      this.applyAudioProperties(video);
      video.play().catch(() => {});
    }

    if (isVod) {
      // Save VOD resume position every 5s without duplicating 250ms UI progress tracking
      this.vodPoller = window.setInterval(() => {
        if (!this.video) return;
        const pos = this.getCurrentPlaybackPositionMs();
        const dur = this.getEffectiveDurationMs(this.video);
        if (pos > 0) {
          this.onVodProgress?.(streamId, pos, dur);
        }
      }, 5000);
    }
  }

  private scheduleSilentAudioCheck(video: HTMLVideoElement) {
    if (this.silentAudioTimer !== null) {
      clearTimeout(this.silentAudioTimer);
      this.silentAudioTimer = null;
    }
    if (this.proxyMode || !this.mediaProxyBaseUrl) return;

    this.silentAudioTimer = window.setTimeout(() => {
      this.silentAudioTimer = null;
      if (
        this.proxyMode ||
        !this.mediaProxyBaseUrl ||
        this.video !== video ||
        video.paused ||
        video.muted ||
        this.previewMuted ||
        video.volume === 0 ||
        video.videoWidth === 0 ||
        video.currentTime < 1.5
      ) {
        return;
      }
      const statsVideo = video as HTMLVideoElement & { webkitAudioDecodedByteCount?: number };
      if (typeof statsVideo.webkitAudioDecodedByteCount === 'number' && statsVideo.webkitAudioDecodedByteCount === 0) {
        this.enableAudioCompatibilityFallback('Silent track -> AAC');
      }
    }, 3000);
  }

  private wireVideoEvents(video: HTMLVideoElement) {
    video.onplaying = () => {
      this.applyAudioProperties(video);
      this.scheduleSilentAudioCheck(video);
      this.updateSnapshot({
        isPlaying: true,
        isBuffering: false,
        errorMessage: null,
        streamInfo: {
          ...this.snapshot.streamInfo,
          resolution: video.videoWidth ? `${video.videoWidth}x${video.videoHeight}` : this.snapshot.streamInfo.resolution,
          isBuffering: false,
          errorMessage: null
        }
      });
    };
    video.onpause = () => this.updateSnapshot({ isPlaying: false });
    video.onwaiting = () => this.updateSnapshot({ isBuffering: true });
    video.ontimeupdate = () => {
      if (!this.snapshot.isVod) return;
      const now = performance.now();
      if (now - this.lastTimeUpdateEmit < 250) return;
      this.lastTimeUpdateEmit = now;
      const pos = this.getCurrentPlaybackPositionMs();
      const dur = this.getEffectiveDurationMs(video);
      this.updateSnapshot({ positionMs: pos, durationMs: dur });
    };
    video.onseeked = () => {
      if (!this.snapshot.isVod) return;
      this.updateSnapshot({
        positionMs: this.getCurrentPlaybackPositionMs(),
        durationMs: this.getEffectiveDurationMs(video)
      });
    };
    video.onloadedmetadata = () => {
      this.applyAudioProperties(video);
      if (this.pendingSeekSec !== null && Number.isFinite(video.duration) && video.duration > 0) {
        const clamped = Math.max(0, Math.min(video.duration, this.pendingSeekSec));
        this.pendingSeekSec = null;
        video.currentTime = clamped;
      } else {
        this.pendingSeekSec = null;
      }
      const effectiveDur = this.getEffectiveDurationMs(video);
      this.updateSnapshot({
        durationMs: effectiveDur,
        positionMs: this.snapshot.isVod ? this.getCurrentPlaybackPositionMs() : this.snapshot.positionMs,
        streamInfo: {
          ...this.snapshot.streamInfo,
          resolution: video.videoWidth ? `${video.videoWidth}x${video.videoHeight}` : this.snapshot.streamInfo.resolution
        }
      });
    };
    video.onerror = () => {
      if (!this.proxyMode && this.mediaProxyBaseUrl && this.snapshot.loadedStreamUrl) {
        this.enableAudioCompatibilityFallback('Compat Remux');
        return;
      }
      this.updateSnapshot({
        isPlaying: false,
        isBuffering: false,
        errorMessage: 'Unable to decode or reach stream'
      });
    };
  }

  private getAvPlay(): {
    open: (url: string) => void;
    close: () => void;
    prepareAsync: (onSuccess: () => void, onError?: (err: unknown) => void) => void;
    play: () => void;
    pause: () => void;
    stop: () => void;
    seekTo: (ms: number) => void;
    getState: () => string;
    getDuration: () => number;
    setDisplayRect: (x: number, y: number, w: number, h: number) => void;
    setDisplayMethod: (method: string) => void;
    setListener: (listener: Record<string, (...args: unknown[]) => void>) => void;
  } | null {
    if (typeof window === 'undefined') return null;
    const w = window as unknown as { webapis?: { avplay?: unknown } };
    return (w.webapis?.avplay as ReturnType<VideoEngine['getAvPlay']>) || null;
  }

  private loadWithAvPlay(
    avplay: NonNullable<ReturnType<VideoEngine['getAvPlay']>>,
    streamId: string,
    streamUrl: string,
    isVod: boolean,
    startPositionMs: number,
    sessionId: number
  ) {
    this.avplayMode = true;
    this.avplayPositionMs = startPositionMs;
    this.avplayDurationMs = 0;
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-avplay-active', 'true');
    }

    try {
      try {
        avplay.stop();
      } catch {
        // ignore if idle
      }
      try {
        avplay.close();
      } catch {
        // ignore if closed
      }

      avplay.open(streamUrl);
      const w = window.innerWidth || 1920;
      const h = window.innerHeight || 1080;
      avplay.setDisplayRect(0, 0, w, h);
      try {
        avplay.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
      } catch {
        // optional on some firmware
      }

      avplay.setListener({
        onbufferingstart: () => {
          if (sessionId !== this.streamSessionId) return;
          this.updateSnapshot({ isBuffering: true });
        },
        onbufferingcomplete: () => {
          if (sessionId !== this.streamSessionId) return;
          this.updateSnapshot({ isBuffering: false });
        },
        oncurrentplaytime: (currentTime: unknown) => {
          if (sessionId !== this.streamSessionId) return;
          const ms = Number(currentTime) || 0;
          this.avplayPositionMs = ms;
          const now = Date.now();
          if (now - this.lastTimeUpdateEmit >= 250) {
            this.lastTimeUpdateEmit = now;
            this.updateSnapshot({ positionMs: ms, durationMs: this.avplayDurationMs, isPlaying: true, isBuffering: false });
          }
        },
        onstreamcompleted: () => {
          if (sessionId !== this.streamSessionId) return;
          this.updateSnapshot({ isPlaying: false, isBuffering: false });
        },
        onerror: (errType: unknown) => {
          if (sessionId !== this.streamSessionId) return;
          this.updateSnapshot({
            isPlaying: false,
            isBuffering: false,
            errorMessage: `Samsung AVPlay error (${String(errType)})`
          });
        }
      });

      avplay.prepareAsync(
        () => {
          if (sessionId !== this.streamSessionId) return;
          try {
            const dur = Number(avplay.getDuration()) || 0;
            this.avplayDurationMs = dur;
            if (isVod && startPositionMs > 0) {
              avplay.seekTo(Math.round(startPositionMs));
            }
            avplay.play();
            this.updateSnapshot({
              isPlaying: true,
              isBuffering: false,
              durationMs: dur,
              errorMessage: null,
              streamInfo: {
                ...this.snapshot.streamInfo,
                decoder: 'Samsung AVPlay (Hardware)',
                isBuffering: false,
                errorMessage: null
              }
            });
          } catch (err) {
            this.updateSnapshot({
              isPlaying: false,
              isBuffering: false,
              errorMessage: err instanceof Error ? err.message : 'AVPlay start failed'
            });
          }
        },
        (err) => {
          if (sessionId !== this.streamSessionId) return;
          this.updateSnapshot({
            isPlaying: false,
            isBuffering: false,
            errorMessage: `Cannot open movie stream (${String(err)})`
          });
        }
      );

      if (isVod) {
        this.vodPoller = window.setInterval(() => {
          if (this.avplayPositionMs > 0) {
            this.onVodProgress?.(streamId, this.avplayPositionMs, this.avplayDurationMs);
          }
        }, 5000);
      }
    } catch (err) {
      this.avplayMode = false;
      if (typeof document !== 'undefined') {
        document.documentElement.removeAttribute('data-avplay-active');
      }
      this.updateSnapshot({
        isPlaying: false,
        isBuffering: false,
        errorMessage: err instanceof Error ? err.message : 'AVPlay initialization failed'
      });
    }
  }

  private teardownEngines() {
    const wasProxy = this.proxyMode;
    this.proxyMode = false;
    if (this.avplayMode) {
      this.avplayMode = false;
      this.avplayPositionMs = 0;
      this.avplayDurationMs = 0;
      if (typeof document !== 'undefined') {
        document.documentElement.removeAttribute('data-avplay-active');
      }
      const avplay = this.getAvPlay();
      if (avplay) {
        try {
          avplay.stop();
        } catch {
          // ignore
        }
        try {
          avplay.close();
        } catch {
          // ignore
        }
      }
    }
    this.proxyStartOffsetSec = 0;
    this.pendingSeekSec = null;
    if (this.silentAudioTimer !== null) {
      clearTimeout(this.silentAudioTimer);
      this.silentAudioTimer = null;
    }
    if (this.vodPoller !== null) {
      clearInterval(this.vodPoller);
      this.vodPoller = null;
    }
    if (this.hls) {
      this.hls.destroy();
      this.hls = null;
    }
    if (this.dash) {
      this.dash.reset();
      this.dash = null;
    }
    if (this.tsPlayer) {
      this.tsPlayer.unload();
      this.tsPlayer.detachMediaElement();
      this.tsPlayer.destroy();
      this.tsPlayer = null;
    }
    if (this.video) {
      try {
        this.video.pause();
      } catch {
        // ignore
      }
      this.video.removeAttribute('src');
      this.video.srcObject = null;
      this.video.load();
    }
    if (wasProxy) {
      window.luminaBridge?.stopMediaProxy?.().catch(() => {});
    }
  }

  private updateSnapshot(partial: Partial<PlaybackSnapshot>) {
    let changed = false;
    for (const key of Object.keys(partial) as Array<keyof PlaybackSnapshot>) {
      if (this.snapshot[key] !== partial[key]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.snapshot = { ...this.snapshot, ...partial };
    for (const l of this.listeners) l(this.snapshot);
  }
}
