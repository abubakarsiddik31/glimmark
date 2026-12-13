// Regenerates every raster brand asset from the SVG sources in assets/logo/.
//
//   pnpm icons
//
// Uses @napi-rs/canvas (Skia bindings with prebuilt binaries; already installed through jsdom). Run it after editing an SVG in
// assets/logo/; the generated PNG/ICO files are committed so contributors never have to run it.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const at = (...p) => join(root, ...p);

function loadCanvas() {
  // Resolve normally; fall back to pnpm's hoisted store if it is only a transitive dependency.
  for (const from of [import.meta.url, join(root, "node_modules/.pnpm/node_modules/")]) {
    try {
      return createRequire(from)("@napi-rs/canvas");
    } catch {
      /* try the next location */
    }
  }
  throw new Error("@napi-rs/canvas not found. Run `pnpm install` first.");
}
const { createCanvas, loadImage } = loadCanvas();

const INK = "#292524";
const PAPER = "#FBF9F4";

const read_bin = (p) => readFileSync(at(p));
const read = (p) => readFileSync(at(p), "utf8");
const svg = (body, view = "0 0 512 512") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="512" height="512">${body}</svg>`;

/** The mark without its rounded tile, for re-framing (maskable, adaptive, full-bleed). */
function markContent(file = "assets/logo/glimmark-mark.svg") {
  return read(file)
    .replace(/<svg[^>]*>/, "")
    .replace("</svg>", "")
    .replace(/<title>.*?<\/title>/, "")
    .replace(/<rect[^>]*rx="112"[^>]*\/>/, "");
}

function reframe(content, { scale, background, radius = 0 }) {
  const bg = background
    ? `<rect width="512" height="512" rx="${radius}" fill="${background}"/>`
    : "";
  return svg(
    `${bg}<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${content}</g>`,
  );
}

async function raster(svgText, size) {
  const img = await loadImage(Buffer.from(svgText));
  const canvas = createCanvas(size, size);
  canvas.getContext("2d").drawImage(img, 0, 0, size, size);
  return canvas.toBuffer("image/png");
}

/** PNG-in-ICO container (Vista+; every browser and Windows version we target reads it). */
function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + pngs.length * 16;
  const dir = pngs.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...dir, ...pngs.map((p) => p.data)]);
}

/** PNG-in-ICNS container (macOS 10.7+): the sizes a Mac app icon is drawn at, 1x and 2x. */
function icns(pngs) {
  const chunks = pngs.map(({ type, data }) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, "ascii");
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const head = Buffer.alloc(8);
  head.write("icns", 0, "ascii");
  head.writeUInt32BE(8 + chunks.reduce((n, c) => n + c.length, 0), 4);
  return Buffer.concat([head, ...chunks]);
}

function out(path, data) {
  mkdirSync(dirname(at(path)), { recursive: true });
  writeFileSync(at(path), data);
  console.log("wrote", path);
}

const tile = read("assets/logo/glimmark-mark.svg");
const favicon = read("assets/logo/glimmark-favicon.svg");
const content = markContent();

// Full-bleed square on solid ink: maskable (safe zone = inner 80 %) and iOS (the OS rounds the corners).
const bleed = reframe(content, { scale: 0.86, background: INK });

// Master
out("assets/icon-1024.png", await raster(tile, 1024));

// Web: PWA, favicon, Apple touch icon
out("apps/web/public/icon-192.png", await raster(tile, 192));
out("apps/web/public/icon-512.png", await raster(tile, 512));
out("apps/web/public/icon-maskable-512.png", await raster(bleed, 512));
out("apps/web/public/apple-touch-icon.png", await raster(bleed, 180));
out("apps/web/public/favicon.svg", favicon);
out(
  "apps/web/public/favicon.ico",
  ico(
    await Promise.all(
      [16, 32, 48].map(async (size) => ({ size, data: await raster(favicon, size) })),
    ),
  ),
);

out("apps/windows/public/favicon.svg", favicon);
out("apps/windows/public/favicon.ico", read_bin("apps/web/public/favicon.ico"));

// Android (Capacitor): `npx @capacitor/assets generate` reads apps/mobile/resources/
out("apps/mobile/resources/icon-only.png", await raster(tile, 1024));
out(
  "apps/mobile/resources/icon-foreground.png",
  await raster(reframe(content, { scale: 0.62 }), 1024),
);
out(
  "apps/mobile/resources/icon-background.png",
  await raster(svg(`<rect width="512" height="512" fill="${INK}"/>`), 1024),
);

// Desktop (Tauri, Windows and macOS): the files tauri.conf.json lists. `tauri icon assets/icon-1024.png`
// would add the rest.
const t = "apps/windows/src-tauri/icons";
out(`${t}/32x32.png`, await raster(favicon, 32));
out(`${t}/128x128.png`, await raster(tile, 128));
out(`${t}/128x128@2x.png`, await raster(tile, 256));
out(`${t}/icon.png`, await raster(tile, 512));
out(
  `${t}/icon.ico`,
  ico(
    await Promise.all(
      [16, 24, 32, 48, 64, 128, 256].map(async (size) => ({
        size,
        data: await raster(size <= 32 ? favicon : tile, size),
      })),
    ),
  ),
);

// macOS: ic11/ic12 are 16 and 32 at 2x, ic07..ic10 are 128..1024 (ic13/ic14 the 2x of 128/256).
out(
  `${t}/icon.icns`,
  icns(
    await Promise.all(
      [
        ["ic11", 32],
        ["ic12", 64],
        ["ic07", 128],
        ["ic13", 256],
        ["ic08", 256],
        ["ic14", 512],
        ["ic09", 512],
        ["ic10", 1024],
      ].map(async ([type, size]) => ({
        type,
        data: await raster(size <= 32 ? favicon : tile, size),
      })),
    ),
  ),
);

// GitHub social preview, 1280 x 640
async function socialPreview() {
  const W = 1280;
  const H = 640;
  const canvas = createCanvas(W, H);
  const g = canvas.getContext("2d");
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);

  // a large soft marker swipe behind the right-hand mark
  g.save();
  g.translate(980, 350);
  g.rotate((-4 * Math.PI) / 180);
  g.fillStyle = "#FBDA83";
  g.globalAlpha = 0.32;
  g.beginPath();
  g.moveTo(-230, 120);
  g.lineTo(-190, 10);
  g.lineTo(270, 10);
  g.lineTo(230, 120);
  g.closePath();
  g.fill();
  g.restore();

  const plain = await loadImage(readFileSync(at("assets/logo/glimmark-mark-plain.svg")));
  g.drawImage(plain, 800, 120, 400, 400);

  const word = await loadImage(readFileSync(at("assets/logo/glimmark-wordmark.svg")));
  g.drawImage(word, 88, 150, 580, (580 * 104) / 512);

  const stack = '"Segoe UI", "Helvetica Neue", Arial, system-ui, sans-serif';
  g.fillStyle = "#292524";
  g.font = `600 40px ${stack}`;
  g.fillText("Highlight PDFs on any device.", 92, 356);
  g.fillStyle = "#57534E";
  g.font = `400 31px ${stack}`;
  g.fillText("Highlights sync through a folder in your", 92, 412);
  g.fillText("own Google Drive. No account, no server.", 92, 456);

  // marker palette strip
  const colors = ["#FBDA83", "#B5D99C", "#8DBBFF", "#E4938E", "#F2B880"];
  colors.forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect((W / colors.length) * i, H - 14, W / colors.length, 14);
  });
  return canvas.toBuffer("image/png");
}
out("assets/social-preview.png", await socialPreview());

console.log("done");
