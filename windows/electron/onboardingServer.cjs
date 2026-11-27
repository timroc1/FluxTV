const http = require('node:http');
const os = require('node:os');
const QRCode = require('qrcode');

const MOBILE_HTML_PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>LuminaTV Setup</title>
  <style>
    :root { color-scheme: dark; }
    body {
      margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at top, #172038, #0B0D12 70%);
      color: #F8FAFC; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px;
    }
    .card {
      width: 100%; max-width: 440px; background: rgba(20, 24, 34, 0.88);
      border: 1px solid rgba(255,255,255,0.14); border-radius: 18px; padding: 24px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.55);
    }
    h1 { margin: 0 0 6px; font-size: 24px; }
    p { margin: 0 0 18px; color: #94A3B8; font-size: 14px; }
    .tabs { display: flex; gap: 10px; margin-bottom: 18px; }
    .tab {
      flex: 1; padding: 11px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.14);
      background: #141822; color: #CBD5E1; font-weight: 600; cursor: pointer;
    }
    .tab.active { background: #3B82F6; color: #FFF; border-color: #3B82F6; }
    label { display: block; font-size: 12px; color: #94A3B8; margin: 12px 0 6px; font-weight: 600; }
    input {
      width: 100%; box-sizing: border-box; padding: 12px 14px; border-radius: 12px;
      border: 1px solid rgba(255,255,255,0.16); background: #0B0D12; color: #F8FAFC; font-size: 15px;
    }
    button.submit {
      width: 100%; margin-top: 20px; padding: 14px; border-radius: 12px; border: none;
      background: #3B82F6; color: #FFF; font-size: 16px; font-weight: 700; cursor: pointer;
    }
    .status { margin-top: 14px; font-size: 14px; font-weight: 600; min-height: 20px; }
    .ok { color: #22C55E; }
    .err { color: #EF4444; }
  </style>
</head>
<body>
  <div class="card">
    <h1>LuminaTV</h1>
    <p>Send your IPTV playlist straight to your Windows TV player.</p>
    <div class="tabs">
      <button class="tab active" id="tabM3u" onclick="setMode('m3u')">M3U URL</button>
      <button class="tab" id="tabXtream" onclick="setMode('xtream')">Xtream Codes</button>
    </div>
    <label>Playlist Name</label>
    <input id="name" placeholder="Living Room PC" value="Living Room PC">
    <div id="m3uFields">
      <label>M3U / M3U8 URL</label>
      <input id="m3uUrl" type="url" placeholder="https://provider.example/playlist.m3u8">
      <label>XMLTV EPG URL (Optional)</label>
      <input id="epgUrl" type="url" placeholder="https://provider.example/epg.xml.gz">
    </div>
    <div id="xtreamFields" style="display:none">
      <label>Server URL</label>
      <input id="serverUrl" type="url" placeholder="http://server.example:8080">
      <label>Username</label>
      <input id="username" placeholder="username">
      <label>Password</label>
      <input id="password" type="password" placeholder="password">
    </div>
    <button class="submit" onclick="send()">Send to LuminaTV</button>
    <div id="status" class="status"></div>
  </div>
  <script>
    let mode = 'm3u';
    function setMode(m) {
      mode = m;
      document.getElementById('tabM3u').classList.toggle('active', m === 'm3u');
      document.getElementById('tabXtream').classList.toggle('active', m === 'xtream');
      document.getElementById('m3uFields').style.display = m === 'm3u' ? 'block' : 'none';
      document.getElementById('xtreamFields').style.display = m === 'xtream' ? 'block' : 'none';
    }
    async function send() {
      const status = document.getElementById('status');
      status.textContent = 'Sending to LuminaTV...';
      status.className = 'status';
      const body = {
        mode,
        name: document.getElementById('name').value,
        m3uUrl: document.getElementById('m3uUrl').value,
        epgUrl: document.getElementById('epgUrl').value,
        serverUrl: document.getElementById('serverUrl').value,
        username: document.getElementById('username').value,
        password: document.getElementById('password').value
      };
      try {
        const res = await fetch('/api/playlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        status.textContent = data.message;
        status.className = 'status ' + (data.ok ? 'ok' : 'err');
      } catch (e) {
        status.textContent = 'Connection error: ' + e;
        status.className = 'status err';
      }
    }
  </script>
</body>
</html>`;

function resolveLocalIpAddress() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        candidates.push(info.address);
      }
    }
  }
  const siteLocal = candidates.find(
    (ip) => ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
  );
  return siteLocal || candidates[0] || '127.0.0.1';
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '0.0.0.0');
  });
}

async function createOnboardingServer(preferredPort = 8787, onSubmission = () => {}) {
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(MOBILE_HTML_PAGE);
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/playlist') {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        try {
          const raw = Buffer.concat(chunks).toString('utf8').trim();
          const payload = raw ? JSON.parse(raw) : {};
          const mode = String(payload.mode || 'm3u').toLowerCase();

          if (mode === 'xtream') {
            const serverUrl = String(payload.serverUrl || '').trim();
            const username = String(payload.username || '').trim();
            const password = String(payload.password || '');
            if (!serverUrl || !username || !password) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, message: 'Server URL, username, and password are required.' }));
              return;
            }
            onSubmission({
              mode: 'xtream',
              name: String(payload.name || '').trim() || 'Xtream IPTV',
              serverUrl,
              username,
              password
            });
          } else {
            const m3uUrl = String(payload.m3uUrl || '').trim();
            if (!m3uUrl) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, message: 'M3U playlist URL is required.' }));
              return;
            }
            onSubmission({
              mode: 'm3u',
              name: String(payload.name || '').trim() || 'My IPTV Playlist',
              m3uUrl,
              epgUrl: String(payload.epgUrl || '').trim()
            });
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, message: 'Sent to LuminaTV! Importing channels now.' }));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, message: 'Malformed JSON payload.' }));
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, message: 'Not found' }));
  });

  if (preferredPort === 0) {
    await listenOnPort(server, 0);
  } else {
    let bound = false;
    let lastErr;
    for (let port = preferredPort; port <= preferredPort + 8; port++) {
      try {
        await listenOnPort(server, port);
        bound = true;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!bound) throw lastErr || new Error('Failed to bind onboarding HTTP port');
  }

  const addr = server.address();
  const listeningPort = typeof addr === 'object' && addr ? addr.port : preferredPort;
  const ip = resolveLocalIpAddress();
  const url = `http://${ip}:${listeningPort}`;
  const qrDataUrl = await QRCode.toDataURL(url, {
    width: 380,
    margin: 2,
    color: { dark: '#0B0D12', light: '#FFFFFF' }
  });

  return {
    port: listeningPort,
    url,
    qrDataUrl,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
      })
  };
}

module.exports = {
  createOnboardingServer,
  resolveLocalIpAddress
};
