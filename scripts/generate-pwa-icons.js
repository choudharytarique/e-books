import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ICONS_DIR = path.resolve(__dirname, '..', 'public', 'icons');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateBookoraPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size * 0.36;
  const rInner = size * 0.23;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const t = (x + y) / (2 * size);

      // Deep futuristic obsidian background
      let r = Math.round(7 + t * 10);
      let g = Math.round(11 + t * 14);
      let b = Math.round(20 + t * 26);
      let a = 255;

      // Glowing outer neon ring
      if (Math.abs(dist - rOuter) < size * 0.032) {
        const ringMix = x / size;
        r = Math.round(0 * (1 - ringMix) + 124 * ringMix);
        g = Math.round(240 * (1 - ringMix) + 58 * ringMix);
        b = Math.round(255 * (1 - ringMix) + 237 * ringMix);
      }

      // Stylized open book / prism pages inside
      const nx = (x - cx) / size;
      const ny = (y - cy) / size;
      const inLeftPage = nx >= -0.22 && nx <= -0.02 && ny >= -0.15 + Math.abs(nx) * 0.2 && ny <= 0.16 + Math.abs(nx) * 0.2;
      const inRightPage = nx >= 0.02 && nx <= 0.22 && ny >= -0.15 + Math.abs(nx) * 0.2 && ny <= 0.16 + Math.abs(nx) * 0.2;
      const inSpine = Math.abs(nx) <= 0.015 && ny >= -0.14 && ny <= 0.18;

      if (inLeftPage) {
        r = 0;
        g = 240;
        b = 255;
      } else if (inRightPage) {
        r = 139;
        g = 92;
        b = 246;
      } else if (inSpine) {
        r = 248;
        g = 250;
        b = 252;
      } else if (dist < rInner && dist > rInner - size * 0.01) {
        r = 56;
        g = 189;
        b = 248;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(ICONS_DIR, { recursive: true });
fs.writeFileSync(path.join(ICONS_DIR, 'icon-192.png'), generateBookoraPng(192));
fs.writeFileSync(path.join(ICONS_DIR, 'icon-512.png'), generateBookoraPng(512));

const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00F0FF"/>
      <stop offset="100%" stop-color="#7C3AED"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="#070B14"/>
  <circle cx="256" cy="256" r="184" fill="none" stroke="url(#g)" stroke-width="18"/>
  <path d="M144 176 L244 204 L244 344 L144 316 Z" fill="#00F0FF"/>
  <path d="M368 176 L268 204 L268 344 L368 316 Z" fill="#7C3AED"/>
  <rect x="250" y="198" width="12" height="150" rx="6" fill="#F8FAFC"/>
</svg>`;
fs.writeFileSync(path.join(ICONS_DIR, 'ebooks-icon.svg'), svgIcon, 'utf8');
console.log('[E-BOOKS] Generated PWA icons: icon-192.png, icon-512.png, ebooks-icon.svg');
