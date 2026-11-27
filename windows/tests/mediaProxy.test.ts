import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildAudioFilterGraph, createMediaProxy, parseFfmpegProbeOutput } = require('../electron/mediaProxy.cjs') as {
  buildAudioFilterGraph: (audioDelayMs?: number) => string;
  parseFfmpegProbeOutput: (stderrText: string) => {
    durationMs: number;
    resolution: string | null;
    videoCodec: string | null;
    fps: string | null;
    audioTracks: Array<{ index: number; language: string; codec: string; channels: string; label: string }>;
  };
  createMediaProxy: (override?: string | null) => Promise<{
    baseUrl: string;
    port: number;
    isAvailable: boolean;
    stopAll: () => void;
    close: () => Promise<void>;
  }>;
};

function requestStatus(url: string, method = 'GET'): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode || 0, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('mediaProxy', () => {
  it('parses FFmpeg duration, video metadata, and audio tracks cleanly', () => {
    const sample = `
Input #0, matroska,webm, from 'https://cdn.example/movie.mkv':
  Duration: 02:14:35.50, start: 0.000000, bitrate: 4512 kb/s
  Stream #0:0: Video: h264 (High), yuv420p(tv, bt709), 1920x1080 [SAR 1:1 DAR 16:9], 23.98 fps, 23.98 tbr
  Stream #0:1(eng): Audio: ac3, 48000 Hz, 5.1(side), fltp, 384 kb/s
  Stream #0:2(spa): Audio: aac (LC), 48000 Hz, stereo, fltp
`;
    const parsed = parseFfmpegProbeOutput(sample);
    expect(parsed.durationMs).toBe(8_075_500);
    expect(parsed.resolution).toBe('1920x1080');
    expect(parsed.videoCodec).toBe('H264');
    expect(parsed.fps).toBe('24 fps');
    expect(parsed.audioTracks).toHaveLength(2);
    expect(parsed.audioTracks[0]).toMatchObject({ index: 0, language: 'eng', codec: 'AC3' });
    expect(parsed.audioTracks[1]).toMatchObject({ index: 1, language: 'spa', codec: 'AAC' });
  });

  it('builds synchronized audio filter graphs with async resample and positive/negative sync offsets', () => {
    expect(buildAudioFilterGraph(0)).toBe('aresample=async=1:min_hard_comp=0.100000:first_pts=0');
    expect(buildAudioFilterGraph(150)).toContain('adelay=150|150');
    expect(buildAudioFilterGraph(-100)).toContain('atrim=start=0.100,asetpts=PTS-STARTPTS');
  });

  it('gracefully reports unavailable when ffmpeg path is missing', async () => {
    const proxy = await createMediaProxy('/nonexistent/ffmpeg-missing');
    expect(proxy.isAvailable).toBe(false);
    await proxy.close();
  });

  it('starts loopback server with bundled ffmpeg-static, validates stream and probe URLs, and closes cleanly', async () => {
    const proxy = await createMediaProxy();
    try {
      expect(proxy.isAvailable).toBe(true);
      expect(proxy.port).toBeGreaterThan(0);

      const health = await requestStatus(`${proxy.baseUrl}/health`);
      expect(health.status).toBe(200);
      expect(JSON.parse(health.body).ok).toBe(true);

      const invalidStream = await requestStatus(`${proxy.baseUrl}/stream?url=ftp://invalid.host/stream.ts`);
      expect(invalidStream.status).toBe(400);

      const invalidProbe = await requestStatus(`${proxy.baseUrl}/probe?url=ftp://invalid.host/movie.mkv`);
      expect(invalidProbe.status).toBe(400);

      const stopped = await requestStatus(`${proxy.baseUrl}/stop-all`, 'POST');
      expect(stopped.status).toBe(204);
    } finally {
      proxy.stopAll();
      await proxy.close();
    }
  });
});
