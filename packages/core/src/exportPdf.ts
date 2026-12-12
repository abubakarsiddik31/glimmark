import type { PDFPage } from "pdf-lib";
import type { Annotation, Rect } from "./types";
import { unrotateRect, normalizeRotation } from "./view";

/** The marker palette as hex, used when writing annotations into a PDF. */
export const MARKER_HEX: Record<string, string> = {
  yellow: "#FBDA83",
  green: "#B5D99C",
  blue: "#8DBBFF",
  pink: "#E4938E",
  orange: "#F2B880",
};

function toRgb(color: string): [number, number, number] {
  const hex = (MARKER_HEX[color] ?? color).replace("#", "");
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  const n = Number.parseInt(full.padEnd(6, "0").slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

interface PageSpace {
  x0: number;
  y0: number;
  width: number;
  height: number;
  /** The page's own /Rotate, which Glimmark's coordinates already include. */
  angle: number;
}

function pageSpace(page: PDFPage): PageSpace {
  const box = page.getMediaBox();
  return {
    x0: box.x,
    y0: box.y,
    width: box.width,
    height: box.height,
    angle: page.getRotation().angle,
  };
}

/** A rectangle in Glimmark coordinates to PDF user space (origin bottom-left). */
function toPdfRect(r: Rect, s: PageSpace) {
  const u = unrotateRect(r, normalizeRotation(s.angle));
  return {
    left: s.x0 + u.x * s.width,
    right: s.x0 + (u.x + u.w) * s.width,
    top: s.y0 + (1 - u.y) * s.height,
    bottom: s.y0 + (1 - u.y - u.h) * s.height,
  };
}

function toPdfPoint(p: { x: number; y: number }, s: PageSpace) {
  const u = unrotateRect({ x: p.x, y: p.y, w: 0, h: 0 }, normalizeRotation(s.angle));
  return { x: s.x0 + u.x * s.width, y: s.y0 + (1 - u.y) * s.height };
}

/**
 * Write annotations into a copy of the PDF.
 *
 * Highlights, underlines, strike-throughs and drawings become standard PDF annotations, so other
 * apps can show and edit them. Text boxes are drawn onto the page. The original bytes are never changed.
 * Throws for password-protected files, which cannot be rewritten without their password.
 */
export async function exportAnnotatedPdf(
  original: Uint8Array,
  annotations: Annotation[],
): Promise<Uint8Array> {
  // Loaded on first use: it is large, and only saving or printing needs it.
  const { PDFDocument, PDFHexString, PDFName, PDFArray, StandardFonts, rgb } =
    await import("pdf-lib");
  // Protected files are refused (the error names the encryption) rather than written back half
  // readable.
  const pdf = await PDFDocument.load(original);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const pages = pdf.getPages();
  const { context } = pdf;

  for (const a of annotations) {
    if (a.deleted) continue;
    const page = pages[a.page - 1];
    if (!page) continue;
    const s = pageSpace(page);
    const color = toRgb(a.color);

    if (a.kind === "highlight" || a.kind === "underline" || a.kind === "strike") {
      const boxes = a.rects.map((r) => toPdfRect(r, s));
      if (boxes.length === 0) continue;
      const quads = boxes.flatMap((b) => [
        b.left,
        b.top,
        b.right,
        b.top,
        b.left,
        b.bottom,
        b.right,
        b.bottom,
      ]);
      const subtype =
        a.kind === "highlight" ? "Highlight" : a.kind === "underline" ? "Underline" : "StrikeOut";
      const dict = context.obj({
        Type: "Annot",
        Subtype: subtype,
        Rect: [
          Math.min(...boxes.map((b) => b.left)),
          Math.min(...boxes.map((b) => b.bottom)),
          Math.max(...boxes.map((b) => b.right)),
          Math.max(...boxes.map((b) => b.top)),
        ],
        QuadPoints: quads,
        C: color,
        F: 4,
      });
      const text = a.note ? `${a.note}` : a.quote;
      if (text) dict.set(PDFName.of("Contents"), PDFHexString.fromText(text));
      page.node.addAnnot(context.register(dict));
    } else if (a.kind === "ink") {
      const width = (a.strokeWidth ?? 0.004) * s.width;
      const lists = (a.paths ?? [])
        .filter((p) => p.length > 0)
        .map((p) =>
          p.flatMap((pt) => {
            const q = toPdfPoint(pt, s);
            return [q.x, q.y];
          }),
        );
      if (lists.length === 0) continue;
      const flat = lists.flat();
      const xs = flat.filter((_, i) => i % 2 === 0);
      const ys = flat.filter((_, i) => i % 2 === 1);
      const dict = context.obj({
        Type: "Annot",
        Subtype: "Ink",
        Rect: [
          Math.min(...xs) - width,
          Math.min(...ys) - width,
          Math.max(...xs) + width,
          Math.max(...ys) + width,
        ],
        InkList: lists,
        C: color,
        BS: { W: width },
        F: 4,
      });
      page.node.addAnnot(context.register(dict));
    } else if (a.kind === "text" && a.text) {
      const box = toPdfRect(a.rects[0] ?? { x: 0, y: 0, w: 0, h: 0 }, s);
      const size = (a.fontSize ?? 0.02) * s.height;
      a.text.split("\n").forEach((line, i) => {
        page.drawText(line, {
          x: box.left,
          y: box.top - size * (i + 1) * 1.15 + size * 0.2,
          size,
          font,
          color: rgb(...color),
        });
      });
    }
  }

  // Annots arrays may be shared references; make sure the catalog stays valid.
  pages.forEach((p) => {
    const annots = p.node.get(PDFName.of("Annots"));
    if (annots instanceof PDFArray && annots.size() === 0) p.node.delete(PDFName.of("Annots"));
  });

  return pdf.save();
}
