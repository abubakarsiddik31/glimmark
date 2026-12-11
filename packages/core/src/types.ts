/** Normalized rectangle: all values are fractions (0..1) of the page width/height at rotation 0. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A point on a page, as fractions (0..1) of its width and height at rotation 0. */
export interface Point {
  x: number;
  y: number;
}

export type AnnotationKind = "highlight" | "underline" | "strike" | "ink" | "text";
export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "orange";

export interface Annotation {
  /** UUID v4, generated on the creating device. */
  id: string;
  kind: AnnotationKind;
  /** 1-based page number. */
  page: number;
  /** One rect per text line. For `ink` and `text` this is the bounding box (one rect). */
  rects: Rect[];
  /** A marker name (see HighlightColor) or a CSS hex color such as `#d92d20`. */
  color: string;
  /** Selected text, used for display, search and re-anchoring. For `text` it mirrors `text`. */
  quote: string;
  /** `ink`: one polyline per stroke. */
  paths?: Point[][];
  /** `ink`: line width as a fraction of the page width. */
  strokeWidth?: number;
  /** `text`: the words in the box. */
  text?: string;
  /** `text`: font size as a fraction of the page height. */
  fontSize?: number;
  prefix?: string;
  suffix?: string;
  note?: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  deviceId: string;
  /** Tombstone. Kept so deletes win over older edits during merge. */
  deleted?: boolean;
}

export interface Bookmark {
  id: string;
  page: number;
  label?: string;
  createdAt: number;
  updatedAt: number;
  deviceId: string;
  deleted?: boolean;
}

export interface ReadingPosition {
  /** 1-based page number. */
  page: number;
  /** Vertical offset inside the page, 0..1. */
  offset: number;
  updatedAt: number;
  deviceId: string;
}

/** Everything Glimmark stores for one PDF. Stored as `<fingerprint>.glimmark.json`. */
export interface GlimmarkDoc {
  version: 1;
  /** PDF.js document fingerprint: identifies the PDF by content, not by name or location. */
  fingerprint: string;
  title?: string;
  annotations: Record<string, Annotation>;
  bookmarks: Record<string, Bookmark>;
  readingPosition?: ReadingPosition;
}
