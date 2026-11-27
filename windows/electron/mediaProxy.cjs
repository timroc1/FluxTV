const http = require('node:http');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

function safeRequireFfmpegStatic() {
  try {
    const resolved = require('ffmpeg-static');
    if (typeof resolved !== 'string' || resolved.length === 0) return null;
    return resolved.replace(/app\.asar([\\/])/i, 'app.asar.unpacked$1');
  } catch {
    return null;
  }
}

function buildAudioFilterGraph(audioDelayMs = 0) {
  const filters = ['aresample=async=1:min_hard_comp=0.100000:first_pts=0'];
  const clamped = Math.max(-2000, Math.min(2000, Math.round(Number(audioDelayMs) || 0)));
  if (clamped > 0) {
    filters.push(`adelay=${clamped}|${clamped}`);
  } else if (clamped < 0) {
    const trimSec = (Math.abs(clamped) / 1000).toFixed(3);
    filters.push(`atrim=start=${trimSec}`, 'asetpts=PTS-STARTPTS');
  }
  return filters.join(',');
}

function parseFfmpegProbeOutput(stderrText) {
  const text = String(stderrText || '');
  let durationMs = 0;
  const durMatch = /Duration:\s*(\d{1,3}):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(text);
  if (durMatch) {
    const h = Number(durMatch[1]);
    const m = Number(durMatch[2]);
    const s = Number.parseFloat(durMatch[3]);
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
      durationMs = Math.round((h * 3600 + m * 60 + s) * 1000);
    }
  }

  let resolution = null;
  let videoCodec = null;
  let fps = null;
  const vidMatch = /Stream #\d+:\d+[^:]*:\s*Video:\s*([^\r\n]+)/i.exec(text);
  if (vidMatch) {
    const vidLine = vidMatch[1];
    videoCodec = (vidLine.split(/[,\s(]/)[0] || '').toUpperCase() || null;
    const resMatch = /\b(\d{3,5}x\d{3,5})\b/.exec(vidLine);
    if (resMatch) resolution = resMatch[1];
    const fpsMatch = /(\d+(?:\.\d+)?)\s*fps\b/i.exec(vidLine);
    if (fpsMatch) fps = `${Math.round(Number.parseFloat(fpsMatch[1]))} fps`;
  }

  const audioTracks = [];
  const audioRegex = /Stream #\d+:\d+(?:\(([^)]+)\))?[^:]*:\s*Audio:\s*([^\r\n]+)/gi;
  let audMatch;
  let idx = 0;
  while ((audMatch = audioRegex.exec(text)) !== null) {
    const lang = (audMatch[1] || 'und').trim();
    const parts = audMatch[2].split(',').map((p) => p.trim());
    const codec = (parts[0]?.split(/\s+/)[0] || 'audio').toUpperCase();
    const channels = parts[2] || parts[1] || '';
    const langPrefix = lang && lang !== 'und' ? `${lang.toUpperCase()} • ` : `Audio ${idx + 1} • `;
    audioTracks.push({
      index: idx,
      language: lang,
      codec,
      channels,
      label: `${langPrefix}${codec}${channels ? ` (${channels})` : ''}`
    });
    idx += 1;
  }

  return {
    durationMs,
    resolution,
    videoCodec,
    fps,
    audioTracks
  };
}

function createMediaProxy(ffmpegPathOverride) {
  const ffmpegPath = ffmpegPathOverride !== undefined ? ffmpegPathOverride : safeRequireFfmpegStatic();
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    return Promise.resolve({
      baseUrl: '',
      port: 0,
      isAvailable: false,
      stopAll() {},
      async close() {}
    });
  }

  const activeProcs = new Set();

  const stopAll = () => {
    for (const proc of activeProcs) {
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore already-exited child processes
      }
    }
    activeProcs.clear();
  };

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

    if (req.method === 'POST' && reqUrl.pathname === '/stop-all') {
      stopAll();
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
      res.end();
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ ok: true, activeStreams: activeProcs.size }));
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/probe') {
      const targetUrl = (reqUrl.searchParams.get('url') || '').trim();
      if (!/^https?:\/\//i.test(targetUrl)) {
        res.writeHead(400, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
        res.end('Invalid stream URL');
        return;
      }

      const probeProc = spawn(
        ffmpegPath,
        ['-hide_banner', '-user_agent', 'LuminaTV/1.0 (Windows Desktop)', '-i', targetUrl],
        { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true }
      );
      activeProcs.add(probeProc);
      const stderrChunks = [];
      let finished = false;
      const timer = setTimeout(() => {
        if (!finished) {
          try {
            probeProc.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
      }, 6000);

      probeProc.stderr.on('data', (chunk) => {
        stderrChunks.push(chunk);
        const text = Buffer.concat(stderrChunks).toString('utf8');
        if (text.includes('At least one output file must be specified')) {
          clearTimeout(timer);
          try {
            probeProc.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
      });

      const sendProbe = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        activeProcs.delete(probeProc);
        const parsed = parseFfmpegProbeOutput(Buffer.concat(stderrChunks).toString('utf8'));
        if (!res.writableEnded) {
          res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
          res.end(JSON.stringify(parsed));
        }
      };

      req.on('close', () => {
        clearTimeout(timer);
        activeProcs.delete(probeProc);
        try {
          probeProc.kill('SIGKILL');
        } catch {
          // ignore
        }
      });
      probeProc.on('error', sendProbe);
      probeProc.on('exit', sendProbe);
      return;
    }

    if (req.method !== 'GET' || reqUrl.pathname !== '/stream') {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const targetUrl = (reqUrl.searchParams.get('url') || '').trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      res.writeHead(400, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
      res.end('Invalid stream URL');
      return;
    }

    const isLive = reqUrl.searchParams.get('live') === '1';
    const rawStart = Number.parseFloat(reqUrl.searchParams.get('start') || '0');
    const startSec = Number.isFinite(rawStart) && rawStart > 0 ? rawStart : 0;
    const rawAudioTrack = Number.parseInt(reqUrl.searchParams.get('audioTrack') || '0', 10);
    const audioTrack = Number.isFinite(rawAudioTrack) && rawAudioTrack >= 0 ? rawAudioTrack : 0;
    const rawDelayMs = Number.parseInt(reqUrl.searchParams.get('audioDelayMs') || '0', 10);
    const audioDelayMs = Number.isFinite(rawDelayMs) ? Math.max(-2000, Math.min(2000, rawDelayMs)) : 0;
    const transcodeVideo = reqUrl.searchParams.get('transcodeVideo') === '1';

    const args = ['-hide_banner', '-loglevel', 'error', '-user_agent', 'LuminaTV/1.0 (Windows Desktop)'];
    if (isLive) {
      args.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
    }
    if (!isLive && startSec > 0) {
      // Align keyframe video copy and AAC audio trim to the exact same seek point
      args.push('-noaccurate_seek', '-ss', String(startSec));
    }
    args.push('-fflags', '+discardcorrupt', '-i', targetUrl);
    args.push('-map', '0:v:0?', '-map', `0:a:${audioTrack}?`);

    if (transcodeVideo) {
      args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23');
    } else {
      args.push('-c:v', 'copy');
    }

    args.push(
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-ar',
      '48000',
      '-b:a',
      '192k',
      '-af',
      buildAudioFilterGraph(audioDelayMs),
      '-avoid_negative_ts',
      'make_zero',
      '-max_interleave_delta',
      '0',
      '-muxpreload',
      '0',
      '-muxdelay',
      '0',
      '-f',
      'mp4',
      '-frag_duration',
      '1000000',
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof',
      'pipe:1'
    );

    const proc = spawn(ffmpegPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    });
    activeProcs.add(proc);

    let killed = false;
    const cleanupProc = () => {
      if (killed) return;
      killed = true;
      activeProcs.delete(proc);
      try {
        proc.stdout.unpipe(res);
      } catch {
        // Ignore unpipe errors
      }
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore already-exited child processes
      }
      if (!res.writableEnded) {
        try {
          res.end();
        } catch {
          // Ignore write after end errors
        }
      }
    };

    res.writeHead(200, {
      'Content-Type': 'video/mp4',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    });

    proc.stdout.pipe(res);

    req.on('close', cleanupProc);
    res.on('close', cleanupProc);
    proc.on('error', () => {
      cleanupProc();
    });
    proc.on('exit', () => {
      cleanupProc();
    });
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;
      resolve({
        baseUrl,
        port,
        isAvailable: true,
        stopAll,
        close: () =>
          new Promise((closeRes) => {
            stopAll();
            server.close(() => closeRes());
          })
      });
    });
  });
}

module.exports = { buildAudioFilterGraph, createMediaProxy, parseFfmpegProbeOutput };
