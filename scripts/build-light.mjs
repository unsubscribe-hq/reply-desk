// Builds light/ from public/: the same desk page, set to Light mode.
// Run after any change to public/: node scripts/build-light.mjs
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('light', { recursive: true });
for (const f of ['desk.css', 'desk.js', 'icon.svg']) copyFileSync('public/' + f, 'light/' + f);
let html = readFileSync('public/index.html', 'utf8');
html = html.replace('<script src="desk.js"></script>', '<script>window.DESK_MODE = \'light\';</script>\n<script src="desk.js"></script>');
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', '');
if (!html.includes("DESK_MODE = 'light'")) throw new Error('could not set Light mode');
writeFileSync('light/index.html', html);
console.log('light/ is up to date');
