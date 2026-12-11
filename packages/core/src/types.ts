/** Normalized rectangle: all values are fractions (0..1) of the page width/height at rotation 0. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type AnnotationKind = "highlight" | "underline" | "strike";
export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "orange";

export interface Annotation {
  /** UUID v4, generated on the creating device. */
  id: string;
  kind: AnnotationKind;
  /** 1-based page number. */
  page: number;
  /** One rect per text line. */
  rects: Rect[];
  color: HighlightColor;
  /** Selected text, used for display, search and re-anchoring. */
  quote: string;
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
