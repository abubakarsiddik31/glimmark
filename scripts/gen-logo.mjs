// Writes every SVG in assets/logo/ from one set of shapes, so the mark, favicon, mono and wordmark can't drift apart.
//
//   node scripts/gen-logo.mjs && pnpm icons
//
// The mark: a page whose torn-off corner became a glimmer, crossed by a marker swipe.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const INK = "#292524";
const PAPER = "#FBF9F4";
const LINE = "#CFC8BB";
const MARKER = "#FBDA83";
const GLIMMER = "#F59E0B";

// Geometry on a 512 grid; the whole mark is centred on (256, 256).
const PAGE =
  "M160 84H280L376 180V404a24 24 0 0 1-24 24H160a24 24 0 0 1-24-24V108a24 24 0 0 1 24-24z";
const LINES = "M176 192h120M176 236h76";
const BAR = "M104 380l34-92h272l-34 92z"; // slanted marker swipe, drawn with a 20 px round join
const BAR_TEXT = "M178 334h130"; // the line of text under the swipe
const tilt = (inner) => `<g transform="rotate(-4 256 334)">${inner}</g>`;
const spark = (cx, cy, r) =>
  `M${cx} ${cy - r}q0 ${r} ${r} ${r}q${-r} 0 ${-r} ${r}q0 ${-r} ${-r} ${-r}q${r} 0 ${r} ${-r}z`;
const SPARK = spark(354, 110, 48);
const SPARK_BIG = spark(350, 114, 62); // favicon: bigger so it survives 16 px

const bar = (fill, text) =>
  tilt(
    `<path d="${BAR}" fill="${fill}" stroke="${fill}" stroke-width="20" stroke-linejoin="round"/>` +
      `<path d="${BAR_TEXT}" stroke="${text}" stroke-width="22" stroke-linecap="round" fill="none"/>`,
  );

const head = (view, w, h) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="${w}" height="${h}" role="img" aria-label="Glimmark">\n  <title>Glimmark</title>\n`;

/** The mark's shapes in colour, without a tile. */
const colour = ({ lines = true, sparkle = SPARK, sparkFill = GLIMMER } = {}) =>
  `<path d="${PAGE}" fill="${PAPER}"/>` +
  (lines
    ? `<path d="${LINES}" stroke="${LINE}" stroke-width="22" stroke-linecap="round" fill="none"/>`
    : "") +
  bar(MARKER, INK) +
  `<path d="${sparkle}" fill="${sparkFill}"/>`;

const tile = (inner, { stroke = "" } = {}) =>
  `<rect ${stroke ? 'x="6" y="6" width="500" height="500" rx="106"' : 'width="512" height="512" rx="112"'} fill="${INK}"${stroke}/>${inner}`;

const mark = head("0 0 512 512", 512, 512) + `  ${tile(colour())}\n</svg>\n`;

const favicon =
  head("0 0 512 512", 512, 512) +
  `  <!-- simplified for 16-32 px: no text lines, heavier swipe, larger glimmer -->\n  ` +
  tile(
    `<path d="${PAGE}" fill="${PAPER}"/>` +
      tilt(
        `<path d="M96 384l34-100h292l-34 100z" fill="${MARKER}" stroke="${MARKER}" stroke-width="28" stroke-linejoin="round"/>`,
      ) +
      `<path d="${SPARK_BIG}" fill="${GLIMMER}"/>`,
  ) +
  `\n</svg>\n`;

// No tile: reads on light and mid backgrounds (README, social preview).
const plain =
  head("0 0 512 512", 512, 512) +
  `  <path d="${PAGE}" fill="${PAPER}" stroke="${INK}" stroke-width="24" stroke-linejoin="round"/>\n` +
  `  <path d="${LINES}" stroke="${LINE}" stroke-width="22" stroke-linecap="round" fill="none"/>\n` +
  `  ${bar(MARKER, INK)}\n` +
  `  <path d="${SPARK}" fill="${GLIMMER}"/>\n</svg>\n`;

// One colour: the page is solid, the swipe is knocked out of it, the swipe's own text line knocked out again.
const monoShapes = (ink, id = "gm") =>
  `<mask id="${id}-page" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">` +
  `<rect width="512" height="512" fill="#fff"/>${tilt(`<path d="${BAR}" fill="#000" stroke="#000" stroke-width="52" stroke-linejoin="round"/>`)}</mask>` +
  `<mask id="${id}-swipe" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">` +
  `<rect width="512" height="512" fill="#fff"/>${tilt(`<path d="${BAR_TEXT}" stroke="#000" stroke-width="22" stroke-linecap="round"/>`)}</mask>` +
  `<path d="${PAGE}" fill="${ink}" mask="url(#${id}-page)"/>` +
  `<g mask="url(#${id}-swipe)">${tilt(`<path d="${BAR}" fill="${ink}" stroke="${ink}" stroke-width="20" stroke-linejoin="round"/>`)}</g>` +
  `<path d="${SPARK}" fill="${ink}"/>`;
const mono = head("0 0 512 512", 512, 512) + `  ${monoShapes("#1C1917")}\n</svg>\n`;

// Wordmark: the mark at 104 px tall + the letters (outlined strokes, so no font is needed).
const LETTERS = `<path d="M59.4 20.2A31 31 0 1 0 65 38H42"/>
      <path d="M84 6V70"/>
      <path d="M103 30V70"/>
      <path d="M122 30V70M122 41A11 11 0 0 1 144 41V70M144 41A11 11 0 0 1 166 41V70"/>
      <path d="M185 30V70M185 41A11 11 0 0 1 207 41V70M207 41A11 11 0 0 1 229 41V70"/>
      <circle cx="268" cy="50" r="20"/>
      <path d="M288 30V70"/>
      <path d="M307 30V70M307 46A16 16 0 0 1 323 30"/>
      <path d="M342 6V70M370 30L342 56M352 47L372 70"/>`;
const wordmark = (markSvg, ink, sparkle) =>
  head("0 0 512 104", 512, 104) +
  `  <g transform="scale(0.203125)">${markSvg}</g>\n` +
  `  <g transform="translate(130 12)">\n    <g fill="none" stroke="${ink}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">\n      ${LETTERS}\n    </g>\n` +
  `    <path d="M103-5q0 13 13 13q-13 0-13 13q0-13-13-13q13 0 13-13z" fill="${sparkle}"/>\n  </g>\n</svg>\n`;

const files = {
  "glimmark-mark.svg": mark,
  "glimmark-favicon.svg": favicon,
  "glimmark-mark-plain.svg": plain,
  "glimmark-mark-mono.svg": mono,
  "glimmark-wordmark.svg": wordmark(tile(colour()), "#1C1917", "#D97706"),
  "glimmark-wordmark-dark.svg": wordmark(
    tile(colour(), { stroke: ` stroke="#4A433D" stroke-width="12"` }),
    "#F5F1EA",
    GLIMMER,
  ),
  "glimmark-wordmark-mono.svg": wordmark(monoShapes("#1C1917"), "#1C1917", "#1C1917"),
};

mkdirSync(join(root, "assets/logo"), { recursive: true });
for (const [name, body] of Object.entries(files)) {
  writeFileSync(join(root, "assets/logo", name), body);
  console.log("wrote assets/logo/" + name);
}
