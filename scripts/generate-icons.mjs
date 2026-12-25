/**
 * Generates the PWA icons from one SVG source.
 * Run: node scripts/generate-icons.mjs
 */
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'icons');

function svg({ size, padding = 0 }) {
  const inner = size - padding * 2;
  const radius = inner * 0.22;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1a1230"/>
      <stop offset="1" stop-color="#0B0B0F"/>
    </linearGradient>
    <linearGradient id="mark" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#A07BFF"/>
      <stop offset="1" stop-color="#6631C9"/>
    </linearGradient>
  </defs>
  <rect x="${padding}" y="${padding}" width="${inner}" height="${inner}" rx="${radius}" fill="url(#bg)"/>
  <g transform="translate(${size / 2} ${size / 2}) scale(${inner / 100})">
    <path d="M0 -34 L8 -8 L34 0 L8 8 L0 34 L-8 8 L-34 0 L-8 -8 Z" fill="url(#mark)"/>
    <circle cx="0" cy="0" r="7" fill="#0B0B0F"/>
  </g>
  <rect x="${padding + inner * 0.06}" y="${padding + inner * 0.06}" width="${inner * 0.88}" height="${inner * 0.88}" rx="${radius * 0.85}" fill="none" stroke="#8B5CF6" stroke-opacity="0.35" stroke-width="${Math.max(2, inner * 0.012)}"/>
</svg>`;
}

async function main() {
  await mkdir(outDir, { recursive: true });

  const targets = [
    { file: 'icon-192.png', size: 192, padding: 0 },
    { file: 'icon-512.png', size: 512, padding: 0 },
    { file: 'icon-maskable-512.png', size: 512, padding: 64 },
    { file: 'apple-touch-icon.png', size: 180, padding: 0 },
    { file: 'icon-32.png', size: 32, padding: 0 },
  ];

  for (const target of targets) {
    const buffer = Buffer.from(svg({ size: target.size, padding: target.padding }));
    await sharp(buffer).png({ compressionLevel: 9 }).toFile(path.join(outDir, target.file));
    console.log(`wrote public/icons/${target.file}`);
  }

  // Browser tab icon.
  const favicon = Buffer.from(svg({ size: 64, padding: 0 }));
  await sharp(favicon).png().toFile(path.join(root, 'public', 'favicon.png'));
  console.log('wrote public/favicon.png');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
