'use strict';

// Génère assets/icon.png (256x256) et assets/icon.ico (multi-tailles PNG-in-ICO) sans dépendance externe.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function roundedRectSdf(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size;

  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      // Coordonnées normalisées 0..1
      const x = (px + 0.5) / s;
      const y = (py + 0.5) / s;

      // Fond carré arrondi dégradé bleu M3
      const bgSdf = roundedRectSdf(x, y, 0.5, 0.5, 0.44, 0.44, 0.14);
      const aa = 1.5 / s;
      const bgAlpha = Math.max(0, Math.min(1, (0 - bgSdf) / aa + 0.5));

      if (bgAlpha <= 0) continue;

      const grad = Math.max(0, Math.min(1, x * 0.45 + y * 0.75));
      let r = Math.round(38 * (1 - grad) + 20 * grad);
      let g = Math.round(98 * (1 - grad) + 54 * grad);
      let b = Math.round(230 * (1 - grad) + 150 * grad);

      // Lueur subtile en haut à gauche
      const glow = Math.max(0, 1 - Math.hypot(x - 0.3, y - 0.22) * 1.6);
      r = Math.min(255, Math.round(r + glow * 32));
      g = Math.min(255, Math.round(g + glow * 42));
      b = Math.min(255, Math.round(b + glow * 25));

      // Symbole prise API (plug) centré en blanc net
      const stroke = 0.042;
      const dProngL = distToSegment(x, y, 0.40, 0.24, 0.40, 0.38) - stroke * 0.75;
      const dProngR = distToSegment(x, y, 0.60, 0.24, 0.60, 0.38) - stroke * 0.75;
      const dStem = distToSegment(x, y, 0.50, 0.65, 0.50, 0.79) - stroke * 0.75;

      // Corps de la prise : demi-capsule / rectangle arrondi en bas
      const bodyTop = 0.38;
      const bodySdf =
        y < bodyTop
          ? roundedRectSdf(x, y, 0.50, 0.46, 0.19, 0.08, 0.02)
          : roundedRectSdf(x, y, 0.50, 0.51, 0.19, 0.13, 0.13);

      // Découpe intérieure légère (contour épais style icône moderne)
      const bodyRing = Math.abs(bodySdf) - stroke * 0.65;
      const topBar = distToSegment(x, y, 0.31, 0.38, 0.69, 0.38) - stroke * 0.65;

      // Petit accent "cloud / connect" (point lumineux vert succès en haut à droite)
      const dotDist = Math.hypot(x - 0.74, y - 0.27) - 0.055;

      const glyphSdf = Math.min(dProngL, dProngR, dStem, bodyRing, topBar);
      const glyphAlpha = Math.max(0, Math.min(1, (0 - glyphSdf) / aa + 0.5));
      const dotAlpha = Math.max(0, Math.min(1, (0 - dotDist) / aa + 0.5));

      if (glyphAlpha > 0) {
        r = Math.round(r * (1 - glyphAlpha) + 255 * glyphAlpha);
        g = Math.round(g * (1 - glyphAlpha) + 255 * glyphAlpha);
        b = Math.round(b * (1 - glyphAlpha) + 255 * glyphAlpha);
      }

      if (dotAlpha > 0) {
        r = Math.round(r * (1 - dotAlpha) + 74 * dotAlpha);
        g = Math.round(g * (1 - dotAlpha) + 222 * dotAlpha);
        b = Math.round(b * (1 - dotAlpha) + 128 * dotAlpha);
      }

      const off = (py * s + px) * 4;
      buf[off] = r;
      buf[off + 1] = g;
      buf[off + 2] = b;
      buf[off + 3] = Math.round(bgAlpha * 255);
    }
  }

  return encodePng(size, size, buf);
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirSize = entries.length * 16;
  const dirs = [];
  let offset = 6 + dirSize;

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0; // palette
    dir[3] = 0; // reserved
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bpp
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirs.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirs, ...entries.map((e) => e.png)]);
}

const outDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(outDir, { recursive: true });

const sizes = [16, 32, 48, 64, 128, 256];
const rendered = sizes.map((size) => ({ size, png: renderIcon(size) }));

fs.writeFileSync(path.join(outDir, 'icon.png'), rendered[rendered.length - 1].png);
fs.writeFileSync(path.join(outDir, 'icon.ico'), buildIco(rendered));
console.log('Generated assets/icon.png and assets/icon.ico');
