// Generates PWA + Capacitor brand icons without any image library.
// Draws a rounded-square #004AAD tile with a white medical cross (brand).
// Usage: node scripts/generate-icons.mjs
import zlib from 'zlib';
import fs from 'fs';
import path from 'path';

const BRAND = [0x00, 0x4a, 0xad]; // #004AAD
const WHITE = [255, 255, 255];

// Signed distance helpers (in pixel units, centered coords)
const sdRoundedRect = (px, py, hw, hh, r) => {
  const qx = Math.abs(px) - (hw - r);
  const qy = Math.abs(py) - (hh - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
};

// Coverage of a rounded-rect cross (union of two rounded bars) at point p
const crossCoverage = (px, py, arm, len, r) => {
  const d1 = sdRoundedRect(px, py, arm / 2, len / 2, r);           // vertical bar
  const d2 = sdRoundedRect(px, py, len / 2, arm / 2, r);           // horizontal bar
  const d = Math.min(d1, d2);
  return Math.max(0, Math.min(1, 0.5 - d)); // ~1px AA falloff
};

const tileCoverage = (px, py, size, corner) => {
  const d = sdRoundedRect(px, py, size / 2, size / 2, corner);
  return Math.max(0, Math.min(1, 0.5 - d));
};

// Render one RGBA PNG at `size` with optional transparent corners.
function renderIcon(size, { maskable = false } = {}) {
  const rows = [];
  const half = size / 2;
  const scale = size / 1024;
  const corner = maskable ? 0 : 180 * scale;      // maskable = full-bleed square
  const crossArm = 176 * scale * (maskable ? 0.78 : 1); // stay inside maskable safe zone
  const crossLen = 560 * scale * (maskable ? 0.78 : 1);
  const crossR = crossArm / 2;
  const SS = 3; // 3x3 supersampling
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      let covTile = 0, covCross = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x - half + (sx + 0.5) / SS;
          const py = y - half + (sy + 0.5) / SS;
          covTile += tileCoverage(px, py, size, corner) / (SS * SS);
          covCross += crossCoverage(px, py, crossArm, crossLen, crossR) / (SS * SS);
        }
      }
      // composite: bg (BRAND or transparent) -> white cross
      let r = BRAND[0], g = BRAND[1], b = BRAND[2], a = Math.round(covTile * 255);
      if (covCross > 0) {
        r = Math.round(WHITE[0] * covCross + r * (1 - covCross));
        g = Math.round(WHITE[1] * covCross + g * (1 - covCross));
        b = Math.round(WHITE[2] * covCross + b * (1 - covCross));
      }
      const off = 1 + (x * 4);
      row[off] = r; row[off + 1] = g; row[off + 2] = b; row[off + 3] = a;
    }
    rows.push(row);
  }
  return encodePNG(size, size, rows);
}

function encodePNG(w, h, rows) {
  const raw = Buffer.concat(rows);
  const idat = zlib.deflateSync(raw, { level: 9 });
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

let crcTable;
function crc32(buf) {
  if (!crcTable) {
    crcTable = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of buf) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const out = path.resolve('public');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'pwa-192.png'), renderIcon(192));
fs.writeFileSync(path.join(out, 'pwa-512.png'), renderIcon(512));
fs.writeFileSync(path.join(out, 'pwa-maskable-512.png'), renderIcon(512, { maskable: true }));
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), renderIcon(180));
fs.mkdirSync(path.resolve('assets'), { recursive: true });
fs.writeFileSync(path.resolve('assets', 'icon.png'), renderIcon(1024)); // Capacitor source

// Splash: solid brand background with a centered white cross (Capacitor source)
const SPLASH = 2732;
{
  const half = SPLASH / 2;
  const scale = SPLASH / 1024;
  const crossArm = 300 * scale;
  const crossLen = 950 * scale;
  const rows = [];
  for (let y = 0; y < SPLASH; y++) {
    const row = Buffer.alloc(1 + SPLASH * 4);
    row[0] = 0;
    for (let x = 0; x < SPLASH; x++) {
      const cov = crossCoverage(x - half, y - half, crossArm, crossLen, crossArm / 2);
      const off = 1 + x * 4;
      row[off] = Math.round(WHITE[0] * cov + BRAND[0] * (1 - cov));
      row[off + 1] = Math.round(WHITE[1] * cov + BRAND[1] * (1 - cov));
      row[off + 2] = Math.round(WHITE[2] * cov + BRAND[2] * (1 - cov));
      row[off + 3] = 255;
    }
    rows.push(row);
  }
  fs.writeFileSync(path.resolve('assets', 'splash.png'), encodePNG(SPLASH, SPLASH, rows));
}
console.log('Icons generated: public/pwa-192.png, pwa-512.png, pwa-maskable-512.png, apple-touch-icon.png, assets/icon.png, assets/splash.png');
