#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Generates a crisp 18x18 RGBA monochrome template PNG icon for macOS/Windows System Tray
// without requiring any external image dependency.
const width = 18;
const height = 18;
const raw = Buffer.alloc((width * 4 + 1) * height, 0);

function setPixel(x, y, a = 255) {
  if (x < 0 || x >= width || y < 0 || y >= height) return;
  const rowOffset = y * (width * 4 + 1) + 1;
  const idx = rowOffset + x * 4;
  raw[idx] = 28;
  raw[idx + 1] = 25;
  raw[idx + 2] = 23;
  raw[idx + 3] = a;
}

// Draw a rounded K monogram inside 18x18
for (let x = 2; x <= 15; x++) {
  setPixel(x, 2, 220);
  setPixel(x, 15, 220);
}
for (let y = 2; y <= 15; y++) {
  setPixel(2, y, 220);
  setPixel(15, y, 220);
}
for (let y = 5; y <= 12; y++) {
  setPixel(5, y, 255);
  setPixel(6, y, 255);
}
setPixel(8, 8, 255);
setPixel(9, 7, 255);
setPixel(10, 6, 255);
setPixel(11, 5, 255);
setPixel(8, 9, 255);
setPixel(9, 10, 255);
setPixel(10, 11, 255);
setPixel(11, 12, 255);

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(width, 0);
ihdr.writeUInt32BE(height, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const idat = zlib.deflateSync(raw);
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', idat),
  chunk('IEND', Buffer.alloc(0)),
]);

const outPath = path.resolve(process.cwd(), 'resources', 'tray-icon.png');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, png);
console.log(`Generated tray icon: ${outPath} (${png.length} bytes)`);
