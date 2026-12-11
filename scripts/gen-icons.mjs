// Generates placeholder app icons (indigo tile with a gold highlighter stroke). No dependencies.
// Replace with real artwork later; `pnpm --filter @glimmark/windows tauri icon assets/icon-1024.png`
// then produces the Windows icon set from the 1024 px source.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const INDIGO = [0x2b, 0x3a, 0x67];
const GOLD = [0xf5, 0xb7, 0x00];
const PAPER = [0xfa, 0xf8, 0xf4];

function crc32(buf) {
  let c,
    crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const stroke = { x0: 0.22, x1: 0.78, y0: 0.56, y1: 0.7 };
  const line = { x0: 0.22, x1: 0.6, y0: 0.34, y1: 0.4 };
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const fx = x / size,
        fy = y / size;
      let c = INDIGO;
      if (fx >= line.x0 && fx <= line.x1 && fy >= line.y0 && fy <= line.y1) c = PAPER;
      if (fx >= stroke.x0 && fx <= stroke.x1 && fy >= stroke.y0 && fy <= stroke.y1) c = GOLD;
      const i = y * (size * 4 + 1) + 1 + x * 4;
      raw[i] = c[0];
      raw[i + 1] = c[1];
      raw[i + 2] = c[2];
      raw[i + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync("assets", { recursive: true });
mkdirSync("apps/web/public", { recursive: true });
writeFileSync("assets/icon-1024.png", png(1024));
writeFileSync("apps/web/public/icon-192.png", png(192));
writeFileSync("apps/web/public/icon-512.png", png(512));
console.log("icons written");
