/**
 * Generates the PWA icons from the provided logo image.
 * Run: node scripts/generate-icons.mjs
 */
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'icons');
const source = path.join(root, 'public', 'Vibrant AIdol Glossy Logo.png');

async function main() {
  await mkdir(outDir, { recursive: true });

  const targets = [
    { file: 'icon-192.png', size: 192 },
    { file: 'icon-512.png', size: 512 },
    { file: 'icon-maskable-512.png', size: 512 },
    { file: 'apple-touch-icon.png', size: 180 },
    { file: 'icon-32.png', size: 32 },
  ];

  for (const target of targets) {
    await sharp(source)
      .resize(target.size, target.size, { fit: 'cover', position: 'center' })
      .png({ compressionLevel: 9 })
      .toFile(path.join(outDir, target.file));
    console.log(`wrote public/icons/${target.file}`);
  }

  await sharp(source)
    .resize(64, 64, { fit: 'cover', position: 'center' })
    .png()
    .toFile(path.join(root, 'public', 'favicon.png'));
  console.log('wrote public/favicon.png');

  // Keep a web-ready logo copy for in-app use.
  await sharp(source)
    .resize(512, 256, { fit: 'inside' })
    .png({ compressionLevel: 9 })
    .toFile(path.join(root, 'public', 'logo.png'));
  console.log('wrote public/logo.png');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});