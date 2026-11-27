import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const winRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(winRoot, '..');
const tizenDir = path.join(repoRoot, 'tizen');
const stageDir = path.join(tizenDir, 'dist');
const outWgt = path.join(repoRoot, 'FluxTV-SamsungTV.wgt');

const jsBundlePath = path.join(stageDir, 'fluxtv-tizen.js');
if (!fs.existsSync(jsBundlePath)) {
  console.error('Error: tizen/dist/fluxtv-tizen.js not found. Run Vite with vite.tizen.config.ts first.');
  process.exit(1);
}

// 0. Guarantee Chrome 56 / Tizen 4.0+ JS syntax across all bundled dependencies
const rawJs = fs.readFileSync(jsBundlePath, 'utf8');
const transpiled = transformSync(rawJs, {
  loader: 'js',
  target: 'chrome56',
  minify: true,
  charset: 'utf8'
});
fs.writeFileSync(jsBundlePath, transpiled.code, 'utf8');

// Find emitted CSS filename in root
const cssFile = fs.readdirSync(stageDir).find((f) => f.endsWith('.css'));

// 1. Copy Tizen config.xml and icon.png into tizen/dist root
fs.copyFileSync(path.join(tizenDir, 'config.xml'), path.join(stageDir, 'config.xml'));
fs.copyFileSync(path.join(winRoot, 'build', 'icon.png'), path.join(stageDir, 'icon.png'));

// 2. Write a flat Tizen-native index.html (all files in root — zero subdirectories!)
const cssTag = cssFile ? `    <link rel="stylesheet" href="./${cssFile}" />\n` : '';
const tizenHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>FluxTV</title>
${cssTag}    <script type="text/javascript" src="$WEBAPIS/webapis/webapis.js"></script>
    <script type="text/javascript">
      // Polyfills for Samsung Tizen 4.0 - 7.0
      if (typeof globalThis === 'undefined') { window.globalThis = window; }
      if (typeof window.queueMicrotask !== 'function') {
        window.queueMicrotask = function (cb) {
          Promise.resolve().then(cb).catch(function (err) { setTimeout(function () { throw err; }, 0); });
        };
      }
      if (typeof window.AbortController === 'undefined') {
        window.AbortController = function AbortController() {
          var listeners = [];
          this.signal = {
            aborted: false,
            addEventListener: function (_t, fn) { listeners.push(fn); },
            removeEventListener: function (_t, fn) { listeners = listeners.filter(function (f) { return f !== fn; }); }
          };
          this.abort = function () {
            if (this.signal.aborted) return;
            this.signal.aborted = true;
            listeners.forEach(function (fn) { try { fn(); } catch (_) {} });
          };
        };
      }
      if (typeof window.ResizeObserver === 'undefined') {
        window.ResizeObserver = function ResizeObserver() {
          this.observe = function () {};
          this.unobserve = function () {};
          this.disconnect = function () {};
        };
      }
      if (window.crypto && typeof window.crypto.randomUUID !== 'function') {
        window.crypto.randomUUID = function () {
          return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            var r = (Math.random() * 16) | 0;
            return (c === 'x' ? r : (r & 3) | 8).toString(16);
          });
        };
      }
      if (!Object.fromEntries) {
        Object.fromEntries = function (entries) {
          var obj = {};
          for (var i = 0; i < entries.length; i++) obj[entries[i][0]] = entries[i][1];
          return obj;
        };
      }
      if (!Array.prototype.at) {
        Array.prototype.at = function (n) {
          n = Math.trunc(n) || 0;
          if (n < 0) n += this.length;
          return n < 0 || n >= this.length ? undefined : this[n];
        };
      }
      if (!String.prototype.replaceAll) {
        String.prototype.replaceAll = function (search, replacement) {
          return this.split(search).join(replacement);
        };
      }

      function showFluxBootError(msg) {
        var box = document.getElementById('flux-boot-error');
        if (box) {
          box.style.display = 'block';
          box.textContent = String(msg || 'Unknown startup error');
        }
      }
      window.onerror = function (msg, src, line, col) {
        showFluxBootError(msg + ' (' + (src || '') + ':' + (line || 0) + ':' + (col || 0) + ')');
      };
      window.addEventListener('unhandledrejection', function (e) {
        showFluxBootError('Promise error: ' + (e && e.reason ? (e.reason.message || e.reason) : e));
      });
    </script>
  </head>
  <body style="margin:0;background:#0B0D12;color:#F8FAFC;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <object id="av-player" type="application/avplayer" style="position:fixed;left:0;top:0;width:1920px;height:1080px;z-index:0;pointer-events:none;"></object>
    <div id="root" style="position:relative;z-index:1;">
      <div style="width:100vw;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:radial-gradient(circle at 25% 15%,#141E36,#0B0D12 70%);">
        <img src="./icon.png" alt="FluxTV" style="width:96px;height:96px;border-radius:20px;" />
        <div style="font-size:34px;font-weight:800;letter-spacing:0.04em;color:#38BDF8;">FluxTV</div>
        <div style="font-size:18px;color:#94A3B8;">Loading on Samsung TV...</div>
        <pre id="flux-boot-error" style="display:none;max-width:80vw;padding:16px;border-radius:12px;background:rgba(239,68,68,0.16);border:1px solid rgba(239,68,68,0.5);color:#FCA5A5;font-size:14px;white-space:pre-wrap;"></pre>
      </div>
    </div>
    <script
      type="text/javascript"
      src="./fluxtv-tizen.js"
      onerror="showFluxBootError('Failed to load ./fluxtv-tizen.js')"
    ></script>
  </body>
</html>
`;
fs.writeFileSync(path.join(stageDir, 'index.html'), tizenHtml, 'utf8');

// 3. Package flat root files into FluxTV-SamsungTV.wgt with standard POSIX ZIP paths
if (fs.existsSync(outWgt)) fs.rmSync(outWgt, { force: true });

if (process.platform === 'win32') {
  execFileSync(
    'python',
    [
      '-c',
      `import os, zipfile; stage = r'${stageDir}'; out = r'${outWgt}'; z = zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED); [z.write(os.path.join(r, f), os.path.relpath(os.path.join(r, f), stage).replace('\\\\', '/')) for r, _, fs in os.walk(stage) for f in fs]; z.close()`
    ],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-r', outWgt, '.'], { cwd: stageDir, stdio: 'inherit' });
}

const stat = fs.statSync(outWgt);
console.log(`Built Samsung Tizen TV package: ${outWgt} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
