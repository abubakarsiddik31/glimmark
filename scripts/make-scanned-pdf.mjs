// Writes an image-only PDF (no text layer), like a scanned document, to test text recognition.
//
//   node scripts/make-scanned-pdf.mjs [output.pdf]
//
// Each page is drawn as a 200 dpi picture, JPEG-compressed and embedded as the only content of a
// US Letter page. The PDF is written by hand, so the only dependency is @napi-rs/canvas.
import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";

const OUT = process.argv[2] ?? "scanned-sample.pdf";
const DPI = 200;
const W = Math.round(8.5 * DPI);
const H = Math.round(11 * DPI);

const PAGES = [
  {
    title: "The Quiet Library",
    body: [
      "Deep work is the ability to focus without distraction on a cognitively demanding task.",
      "It lets you master hard things quickly and produce better results in less time.",
      "",
      "Shallow work, by contrast, is logistical style work that is often performed while",
      "distracted. Email, meetings and chat rooms fill the day and leave little room",
      "for anything that is difficult to replace.",
      "",
      "The library keeps one rule above all others: protect the silence of the reading room.",
    ],
  },
  {
    title: "Habits of Attention",
    body: [
      "Attention is trained like a muscle. A short walk, a closed door and a single task",
      "are enough to begin. Highlight the sentences that change how you think, and",
      "return to them later when the details have faded.",
      "",
      "Memory favours what is marked, repeated and connected to something already known.",
      "A margin note written today saves an hour of searching next month.",
    ],
  },
  {
    title: "Closing Notes",
    body: [
      "Reading is slow on purpose. The reward is not speed but depth.",
      "",
      "Every highlight is a small promise to come back and think a little longer.",
    ],
  },
];

function drawPage({ title, body }, index) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f7f5ef";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#1b1b1b";
  ctx.textBaseline = "alphabetic";

  const margin = Math.round(1.1 * DPI);
  ctx.font = `bold ${Math.round(0.42 * DPI)}px "Times New Roman", serif`;
  ctx.fillText(title, margin, Math.round(1.7 * DPI));

  ctx.font = `${Math.round(0.19 * DPI)}px "Times New Roman", serif`;
  const lead = Math.round(0.34 * DPI);
  let y = Math.round(2.6 * DPI);
  for (const line of body) {
    if (line) ctx.fillText(line, margin, y);
    y += lead;
  }

  ctx.font = `${Math.round(0.14 * DPI)}px "Times New Roman", serif`;
  ctx.fillText(String(index + 1), W / 2, H - Math.round(0.8 * DPI));

  // A little sensor noise so it does not look born digital.
  const image = ctx.getImageData(0, 0, W, H);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    image.data[i] = Math.max(0, Math.min(255, image.data[i] + n));
    image.data[i + 1] = Math.max(0, Math.min(255, image.data[i + 1] + n));
    image.data[i + 2] = Math.max(0, Math.min(255, image.data[i + 2] + n));
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toBuffer("image/jpeg", 82);
}

// --- Minimal PDF writer --------------------------------------------------------------------
const chunks = [];
let length = 0;
const offsets = [];
const push = (data) => {
  const buf = typeof data === "string" ? Buffer.from(data, "latin1") : data;
  chunks.push(buf);
  length += buf.length;
};
const object = (id, body) => {
  offsets[id] = length;
  push(`${id} 0 obj\n`);
  push(body);
  push("\nendobj\n");
};

const pageIds = PAGES.map((_, i) => 3 + i * 3);
push("%PDF-1.4\n");
object(1, "<< /Type /Catalog /Pages 2 0 R >>");
object(
  2,
  `<< /Type /Pages /Count ${PAGES.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`,
);

PAGES.forEach((page, i) => {
  const pageId = pageIds[i];
  const imageId = pageId + 1;
  const contentId = pageId + 2;
  const jpeg = drawPage(page, i);
  object(
    pageId,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
  );
  offsets[imageId] = length;
  push(
    `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
  );
  push(jpeg);
  push("\nendstream\nendobj\n");
  const content = "q 612 0 0 792 0 0 cm /Im0 Do Q";
  object(contentId, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
});

const xref = length;
const count = 3 + PAGES.length * 3;
push(`xref\n0 ${count}\n0000000000 65535 f \n`);
for (let id = 1; id < count; id++) push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

writeFileSync(OUT, Buffer.concat(chunks));
console.log(`Wrote ${OUT} (${PAGES.length} pages, no text layer)`);
