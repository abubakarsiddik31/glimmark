import type { OcrWord, RawWordBox } from "./types";

const round = (n: number) => Math.round(n * 10_000) / 10_000;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Turn an engine's pixel boxes into normalized words: whitespace is trimmed, empty, unreadable
 * and degenerate boxes are dropped, and coordinates are clamped to the page and rounded so the
 * cached copy stays small. Reading order is kept.
 */
export function wordsFromBoxes(
  boxes: RawWordBox[],
  width: number,
  height: number,
  minConfidence = 0,
): OcrWord[] {
  if (width <= 0 || height <= 0) return [];
  const words: OcrWord[] = [];
  for (const box of boxes) {
    const text = box.text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (box.confidence !== undefined && box.confidence < minConfidence) continue;
    const x = clamp01(Math.min(box.x0, box.x1) / width);
    const y = clamp01(Math.min(box.y0, box.y1) / height);
    const right = clamp01(Math.max(box.x0, box.x1) / width);
    const bottom = clamp01(Math.max(box.y0, box.y1) / height);
    const w = right - x;
    const h = bottom - y;
    if (!(w > 0 && h > 0)) continue;
    words.push({ text, x: round(x), y: round(y), w: round(w), h: round(h) });
  }
  return words;
}

/**
 * The page's text as find and read aloud see it: words joined by single spaces. The on-screen
 * layer has one element per word, so match counts agree with what gets marked.
 */
export function ocrPageText(words: readonly OcrWord[]): string {
  return words.map((w) => w.text).join(" ");
}

/** Where a word sits on screen, in CSS pixels, before the page is rotated. */
export interface WordLayout {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Font size that makes the text's own box as tall as the word. */
  fontSize: number;
}

export function layoutWord(word: OcrWord, pageWidth: number, pageHeight: number): WordLayout {
  const height = word.h * pageHeight;
  return {
    left: word.x * pageWidth,
    top: word.y * pageHeight,
    width: word.w * pageWidth,
    height,
    // The layer's font is set up so one em is exactly the height of its text box.
    fontSize: height,
  };
}

type Matrix = [number, number, number, number, number, number];

/**
 * CSS matrix that turns a layer laid out in the page's own orientation (`width` x `height`) so it
 * lines up with the page shown rotated clockwise by `rotation` (0, 90, 180 or 270). Agrees with
 * `rotatePoint` in core.
 */
export function rotationMatrix(rotation: number, width: number, height: number): Matrix {
  switch (((rotation % 360) + 360) % 360) {
    case 90:
      return [0, 1, -1, 0, height, 0];
    case 180:
      return [-1, 0, 0, -1, width, height];
    case 270:
      return [0, -1, 1, 0, 0, width];
    default:
      return [1, 0, 0, 1, 0, 0];
  }
}

export function rotationTransform(rotation: number, width: number, height: number): string {
  return `matrix(${rotationMatrix(rotation, width, height).join(", ")})`;
}
