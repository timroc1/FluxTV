export function needsContainerRemux(streamUrl: string): boolean {
  const path = streamUrl.toLowerCase().split('?')[0];
  return path.endsWith('.mkv') || path.endsWith('.avi');
}

export function isIncompatibleAudioCodec(codecString: string): boolean {
  const c = codecString.toLowerCase();
  return (
    c.includes('ac-3') ||
    c.includes('ec-3') ||
    c.includes('ac3') ||
    c.includes('eac3') ||
    c.includes('dts') ||
    c.includes('mp4a.a5') ||
    c.includes('mp4a.a6') ||
    c.includes('truehd') ||
    c.includes('mlp') ||
    c.includes('mp2')
  );
}

export function buildMediaProxyStreamUrl(
  baseUrl: string,
  streamUrl: string,
  opts: { isLive: boolean; startSec?: number; audioTrack?: number; transcodeVideo?: boolean; audioDelayMs?: number }
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({
    url: streamUrl,
    live: opts.isLive ? '1' : '0',
    audioTrack: String(Math.max(0, opts.audioTrack ?? 0))
  });
  if (!opts.isLive && opts.startSec && opts.startSec > 0) {
    params.set('start', String(Math.floor(opts.startSec)));
  }
  if (opts.transcodeVideo) {
    params.set('transcodeVideo', '1');
  }
  if (opts.audioDelayMs && Math.round(opts.audioDelayMs) !== 0) {
    params.set('audioDelayMs', String(Math.max(-2000, Math.min(2000, Math.round(opts.audioDelayMs)))));
  }
  return `${cleanBase}/stream?${params.toString()}`;
}

export function buildMediaProxyProbeUrl(baseUrl: string, streamUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({ url: streamUrl });
  return `${cleanBase}/probe?${params.toString()}`;
}

export function clampPlaybackPositionMs(posMs: number, durationMs: number): number {
  const safePos = Number.isFinite(posMs) ? Math.max(0, Math.round(posMs)) : 0;
  if (Number.isFinite(durationMs) && durationMs > 0) {
    return Math.min(Math.round(durationMs), safePos);
  }
  return safePos;
}

export function computeVolumeUpdate(vol: number): { volume: number; muted: boolean } {
  const clamped = Math.round(Math.max(0, Math.min(1, vol)) * 100) / 100;
  return { volume: clamped, muted: clamped === 0 };
}

export function computeToggleMute(currentMuted: boolean, currentVolume: number): { volume: number; muted: boolean } {
  const nextMuted = !currentMuted;
  const nextVolume = !nextMuted && currentVolume === 0 ? 0.5 : currentVolume;
  return { volume: nextVolume, muted: nextMuted };
}
