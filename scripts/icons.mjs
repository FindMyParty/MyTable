// npm run icons — rebuilds every app icon from packages/core/icon.svg. The
// results are committed, so this only runs again when the drawing changes.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { log, root } from './backend.mjs';

const svg = fs.readFileSync(path.join(root, 'packages/core/icon.svg'), 'utf-8');
const save = (file, data) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), data);
  log(file);
};

const browser = await chromium.launch({ channel: (process.env.E2E_CHANNEL ?? 'msedge') || undefined });
const page = await browser.newPage();
async function png(size, source = svg) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  return page.screenshot({ omitBackground: true });
}

// .ico: a 6-byte header, one 16-byte entry per size, then the PNGs.
const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = [];
for (const size of sizes) images.push(await png(size));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(size % 256, at); // 0 stands for 256
  header.writeUInt8(size % 256, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(images[i].length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += images[i].length;
});

save('apps/portable/build/icon.ico', Buffer.concat([header, ...images]));
save('apps/web/public/icon.svg', svg);
// iOS rounds the corners itself and paints transparency black.
save('apps/web/public/apple-touch-icon.png', await png(180, svg.replace(/ rx="\d+"/, '')));
await browser.close();

// Browsers keep a site's icon for as long as its address stays the same.
const version = createHash('sha256').update(svg.replaceAll('\r\n', '\n')).digest('hex').slice(0, 8);
const html = fs.readFileSync(path.join(root, 'apps/web/index.html'), 'utf-8');
save('apps/web/index.html', html.replace(/(href="\/(?:icon\.svg|apple-touch-icon\.png))(?:\?v=\w+)?"/g, `$1?v=${version}"`));
