import "pdfjs-dist/web/pdf_viewer.css";
import "./viewer.css";

export { DocumentView, type DocumentViewProps } from "./DocumentView";
export { Thumbnails } from "./Thumbnails";
export { OcrPages } from "./ocr/pages";
export { detectScanned, findScannedPages, renderPageForOcr } from "./ocr/pdfOcr";
export {
  MIN_TEXT_CHARS,
  classifyScan,
  isScannedPage,
  nextOcrPage,
  ocrRenderScale,
  samplePages,
  type PageProbe,
  type ScanVerdict,
} from "./ocr/scan";
export type { OcrEngine, OcrImage, OcrRecognizeOptions, OcrWord, RawWordBox } from "./ocr/types";
export { ocrPageText, wordsFromBoxes } from "./ocr/words";
export {
  findInPdf,
  firstPageSize,
  fitWidthScale,
  getEmbeddedPageText,
  getOutline,
  getPageText,
  loadPdf,
  renderCover,
  looksLikePdf,
  classifyLoadError,
  PdfLoadError,
  type LoadOptions,
  type LoadedPdf,
  type PdfLoadErrorKind,
  type OutlineNode,
  type PageMatchCount,
} from "./pdf";
export { type SelectionInfo } from "./selection";
export type { FindOptions, Layout, Pen, Tool, ToolHandlers, ZoomSetting } from "./types";
