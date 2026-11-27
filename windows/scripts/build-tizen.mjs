import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const winRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(winRoot, '..');
const distDir = path.join(winRoot, 'dist');
const tizenDir = path.join(repoRoot, 'tizen');
const stageDir = path.join(tizenDir, 'dist');
const outWgt = path.join(repoRoot, 'FluxTV-SamsungTV.wgt');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('Error: windows/dist/index.html not found. Run "npm run build" first.');
  process.exit(1);
}

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

// 1. Copy built web app into tizen/dist
fs.cpSync(distDir, stageDir, { recursive: true });

// 2. Copy Tizen config.xml and icon.png
fs.copyFileSync(path.join(tizenDir, 'config.xml'), path.join(stageDir, 'config.xml'));
fs.copyFileSync(path.join(winRoot, 'build', 'icon.png'), path.join(stageDir, 'icon.png'));

// 3. Inject Samsung WebAPIs script into index.html for Tizen TV
const indexPath = path.join(stageDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes('$WEBAPIS/webapis/webapis.js')) {
  html = html.replace(
    '</head>',
    '    <script type="text/javascript" src="$WEBAPIS/webapis/webapis.js"></script>\n  </head>'
  );
  fs.writeFileSync(indexPath, html, 'utf8');
}

// 4. Package tizen/dist/* into FluxTV-SamsungTV.wgt (standard ZIP archive with .wgt extension)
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
