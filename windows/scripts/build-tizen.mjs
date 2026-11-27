import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const winRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(winRoot, '..');
const tizenDir = path.join(repoRoot, 'tizen');
const stageDir = path.join(tizenDir, 'dist');
const outWgt = path.join(repoRoot, 'FluxTV-SamsungTV.wgt');

const jsBundlePath = path.join(stageDir, 'assets', 'fluxtv-tizen.js');
if (!fs.existsSync(jsBundlePath)) {
  console.error('Error: tizen/dist/assets/fluxtv-tizen.js not found. Run Vite with vite.tizen.config.ts first.');
  process.exit(1);
}

// Find emitted CSS filename (usually assets/style.css or assets/index.css)
const assetsDir = path.join(stageDir, 'assets');
const cssFile = fs.readdirSync(assetsDir).find((f) => f.endsWith('.css'));

// 1. Copy Tizen config.xml and icon.png into tizen/dist
fs.copyFileSync(path.join(tizenDir, 'config.xml'), path.join(stageDir, 'config.xml'));
fs.copyFileSync(path.join(winRoot, 'build', 'icon.png'), path.join(stageDir, 'icon.png'));

// 2. Write a clean Tizen-native index.html (NO type="module", NO crossorigin, NO restrictive CSP)
const cssTag = cssFile ? `    <link rel="stylesheet" href="./assets/${cssFile}" />\n` : '';
const tizenHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>FluxTV</title>
${cssTag}    <script type="text/javascript" src="$WEBAPIS/webapis/webapis.js"></script>
    <script type="text/javascript">
      window.addEventListener('error', function (e) {
        var root = document.getElementById('root');
        if (root && root.childNodes.length === 0) {
          root.innerHTML = '<div style="padding:40px;font-family:sans-serif;color:#F8FAFC;background:#0B0D12;min-height:100vh;">'
            + '<h2 style="color:#38BDF8;margin:0 0 12px;">FluxTV Startup Error</h2>'
            + '<pre style="white-space:pre-wrap;color:#FCA5A5;font-size:16px;">'
            + String(e.message || e.error || 'Unknown error') + '</pre></div>';
        }
      });
    </script>
  </head>
  <body style="margin:0;background:#0B0D12;color:#F8FAFC;overflow:hidden;">
    <div id="root"></div>
    <script type="text/javascript" src="./assets/fluxtv-tizen.js"></script>
  </body>
</html>
`;
fs.writeFileSync(path.join(stageDir, 'index.html'), tizenHtml, 'utf8');

// 3. Package tizen/dist/* into FluxTV-SamsungTV.wgt (ZIP archive with .wgt extension)
if (fs.existsSync(outWgt)) fs.rmSync(outWgt, { force: true });

const tempZip = path.join(tizenDir, 'FluxTV-SamsungTV.zip');
if (fs.existsSync(tempZip)) fs.rmSync(tempZip, { force: true });

if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${stageDir}\\*' -DestinationPath '${tempZip}' -CompressionLevel Optimal -Force`
    ],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-r', tempZip, '.'], { cwd: stageDir, stdio: 'inherit' });
}

fs.renameSync(tempZip, outWgt);
const stat = fs.statSync(outWgt);
console.log(`Built Samsung Tizen TV package: ${outWgt} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
