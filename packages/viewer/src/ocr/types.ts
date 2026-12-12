/**
 * One recognized word. The box is normalized to the page (0..1 of its width and height) in the
 * page's own orientation, the same space annotations use, so it is independent of zoom, device
 * pixels and rotation.
 */
export interface OcrWord {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A bitmap of one upright page, as handed to an engine. */
export type OcrImage = HTMLCanvasElement | OffscreenCanvas;

export interface OcrRecognizeOptions {
  /** Language code understood by the engine, e.g. `eng`. */
  lang: string;
  signal?: AbortSignal;
  /** Progress of this one image, 0..1. */
  onProgress?(fraction: number): void;
}

/**
 * Text recognition behind a small interface so each shell can plug in what suits it: Tesseract
 * in the browser today, a native engine in the Android or Windows apps later.
 */
export interface OcrEngine {
  /** Stable name stored with cached results, e.g. `tesseract-7`. */
  readonly id: string;
  /** Words of one page image in reading order, boxes normalized to the image. */
  recognize(image: OcrImage, options: OcrRecognizeOptions): Promise<OcrWord[]>;
  /** Release workers and memory. Safe to call more than once. */
  dispose(): Promise<void>;
}

/** What an engine reports for one word, in image pixels. */
export interface RawWordBox {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence?: number;
}
