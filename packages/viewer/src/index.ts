import "pdfjs-dist/web/pdf_viewer.css";
import "./viewer.css";

export { DocumentView, type DocumentViewProps } from "./DocumentView";
export { Thumbnails } from "./Thumbnails";
export {
  findInPdf,
  firstPageSize,
  fitWidthScale,
  getOutline,
  getPageText,
  loadPdf,
  type LoadedPdf,
  type OutlineNode,
  type PageMatchCount,
} from "./pdf";
export { type SelectionInfo } from "./selection";
export type { FindOptions, Layout, Pen, Tool, ToolHandlers, ZoomSetting } from "./types";
