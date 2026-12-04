'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const distDir = path.join(rootDir, 'dist');
const unpackedDir = path.join(distDir, 'win-unpacked');
const iconPath = path.join(rootDir, 'assets', 'icon.ico');
const nsiScript = path.join(rootDir, 'build', 'installer.nsi');
const outFile = path.join(distDir, `M3-API-Explorer-Setup-${pkg.version}.exe`);

function findMakensis() {
  const candidates = [];

  if (process.env.MAKENSIS_PATH) {
    candidates.push(process.env.MAKENSIS_PATH);
  }

  // Cache electron-builder (%LOCALAPPDATA%\electron-builder\Cache\nsis-*)
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const ebCache = path.join(localAppData, 'electron-builder', 'Cache');
    if (fs.existsSync(ebCache)) {
      for (const entry of fs.readdirSync(ebCache)) {
        if (!entry.toLowerCase().startsWith('nsis-')) continue;
        const base = path.join(ebCache, entry);
        candidates.push(path.join(base, 'Bin', 'makensis.exe'));
        candidates.push(path.join(base, 'makensis.exe'));
        try {
          for (const sub of fs.readdirSync(base)) {
            const subPath = path.join(base, sub);
            if (fs.statSync(subPath).isDirectory()) {
              candidates.push(path.join(subPath, 'Bin', 'makensis.exe'));
              candidates.push(path.join(subPath, 'makensis.exe'));
            }
          }
        } catch {}
      }
    }
  }

  candidates.push('C:\\Program Files (x86)\\NSIS\\makensis.exe');
  candidates.push('C:\\Program Files\\NSIS\\makensis.exe');

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }

  // Fallback PATH
  const probe = spawnSync('makensis.exe', ['/VERSION'], { encoding: 'utf8' });
  if (probe.status === 0) return 'makensis.exe';

  return null;
}

const skipPack = process.argv.includes('--skip-pack');

if (!skipPack) {
  console.log('1/2 Packaging Electron application (dist/win-unpacked)...');
  const ebBin = path.join(rootDir, 'node_modules', '.bin', 'electron-builder.cmd');
  const res = spawnSync(ebBin, ['--win', '--dir'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: true,
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

if (!fs.existsSync(path.join(unpackedDir, 'M3 API Explorer.exe'))) {
  console.error('Erreur : dist/win-unpacked/M3 API Explorer.exe introuvable.');
  process.exit(1);
}

const makensis = findMakensis();
if (!makensis) {
  console.error(
    'Erreur : makensis.exe introuvable. Installez NSIS ou exécutez d’abord `npx electron-builder --win nsis` pour peupler le cache.'
  );
  process.exit(1);
}

console.log(`2/2 Compilation de l'installateur Windows avec ${makensis}...`);
execFileSync(
  makensis,
  [
    `/DAPP_VERSION=${pkg.version}`,
    `/DSOURCE_DIR=${unpackedDir}`,
    `/DICON_PATH=${iconPath}`,
    `/DOUT_FILE=${outFile}`,
    nsiScript,
  ],
  { cwd: rootDir, stdio: 'inherit' }
);

const sizeMb = (fs.statSync(outFile).size / (1024 * 1024)).toFixed(1);
console.log(`\nInstallateur généré avec succès : ${outFile} (${sizeMb} Mo)`);
