import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const tauriDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(tauriDir, '..');
const distDir = resolve(tauriDir, 'dist');

const STATIC_ENTRIES = [
  'index.html',
  'style.css',
  'script.js',
  'manifest.json',
  'sw.js',
  'js',
  'icons'
];

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

for (const entry of STATIC_ENTRIES) {
  const src = resolve(rootDir, entry);
  if (!existsSync(src)) continue;
  const dest = resolve(distDir, entry);
  cpSync(src, dest, { recursive: true });
}

console.log(`Synced static frontend assets to ${distDir}`);
