// Writes a set of PDFs for trying the reader by hand: ordinary text, rotated pages, two columns,
// a very large document, a password-protected one, a corrupt one and a file that is not a PDF.
//
//   node scripts/make-test-pdfs.mjs [output-dir]
//
// The password-protected file is "locked.pdf" (password: glimmark). It needs Python with `pypdf`
// and is skipped, with a notice, when that is not installed.
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

// pdf-lib is a dependency of @glimmark/core, so load it from there.
const require = createRequire(new URL("../packages/core/package.json", import.meta.url));
const { PDFDocument, StandardFonts, degrees, rgb } = require("pdf-lib");

const OUT = resolve(process.argv[2] ?? "test-pdfs");
mkdirSync(OUT, { recursive: true });

const PARAGRAPH =
  "Attention is trained like a muscle. A short walk, a closed door and a single task are enough to begin. " +
  "Highlight the sentences that change how you think, and return to them later when the details have faded. " +
  "Memory favours what is marked, repeated and connected to something already known. " +
  "A margin note written today saves an hour of searching next month.";

function wrap(text, font, size, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

async function textPage(pdf, fonts, title, columns = 1) {
  const page = pdf.addPage([612, 792]);
  page.drawText(title, { x: 54, y: 730, size: 24, font: fonts.bold, color: rgb(0.1, 0.1, 0.1) });
  const gutter = 24;
  const colW = (612 - 108 - gutter * (columns - 1)) / columns;
  for (let c = 0; c < columns; c++) {
    let y = 690;
    const x = 54 + c * (colW + gutter);
    for (let p = 0; p < 4 && y > 90; p++) {
      for (const line of wrap(PARAGRAPH, fonts.body, 11, colW)) {
        if (y < 72) break;
        page.drawText(line, { x, y, size: 11, font: fonts.body, color: rgb(0.1, 0.1, 0.1) });
        y -= 15;
      }
      y -= 12;
    }
  }
  return page;
}

async function build(name, make) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(name);
  const fonts = {
    body: await pdf.embedFont(StandardFonts.TimesRoman),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };
  await make(pdf, fonts);
  const bytes = await pdf.save();
  writeFileSync(join(OUT, `${name}.pdf`), bytes);
  return bytes;
}

await build("sample", async (pdf, fonts) => {
  await textPage(pdf, fonts, "Chapter 1: Deep work");
  await textPage(pdf, fonts, "Chapter 2: Two columns", 2);
  await textPage(pdf, fonts, "Chapter 3: Habits");
  await textPage(pdf, fonts, "Chapter 4: Three columns", 3);
  await textPage(pdf, fonts, "Chapter 5: Notes");
});

await build("rotated", async (pdf, fonts) => {
  for (const turn of [0, 90, 180, 270]) {
    const page = await textPage(pdf, fonts, `Page rotated ${turn}`);
    page.setRotation(degrees(turn));
  }
});

await build("big", async (pdf, fonts) => {
  for (let i = 1; i <= 250; i++) await textPage(pdf, fonts, `Page ${i} of 250`);
});

const plain = await build("plain-for-lock", async (pdf, fonts) => {
  await textPage(pdf, fonts, "Secret chapter");
  await textPage(pdf, fonts, "Another secret page");
});
writeFileSync(join(OUT, "corrupt.pdf"), plain.slice(0, Math.floor(plain.length / 3)));
writeFileSync(join(OUT, "not-a-pdf.pdf"), "This is just a text file with a .pdf name.\n");

const lock = spawnSync(
  "python",
  [
    "-c",
    [
      "import sys",
      "from pypdf import PdfReader, PdfWriter",
      "w = PdfWriter(clone_from=PdfReader(sys.argv[1]))",
      "w.encrypt('glimmark', algorithm='RC4-128')",
      "w.write(sys.argv[2])",
    ].join("\n"),
    join(OUT, "plain-for-lock.pdf"),
    join(OUT, "locked.pdf"),
  ],
  { encoding: "utf8" },
);
if (lock.status !== 0) console.warn("locked.pdf skipped (needs Python with pypdf).");

console.log(`Wrote test PDFs to ${OUT}`);
