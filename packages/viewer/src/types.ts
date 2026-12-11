import type { Point } from "@glimmark/core";

export type Tool = "select" | "highlight" | "draw" | "text" | "erase";

/** `single` is one column of pages; `two` shows pages side by side. */
export type Layout = "single" | "two";

export type ZoomSetting =
  { mode: "fit-width" } | { mode: "fit-page" } | { mode: "custom"; scale: number };

/** Drawing style. `width` is a fraction of the page width. */
export interface Pen {
  color: string;
  width: number;
}

export interface FindOptions {
  query: string;
  matchCase: boolean;
  /** The match to emphasise: the `nth` (0-based) occurrence on `page`. */
  active?: { page: number; nth: number };
}

/** What the page tools report back. Points are in the page's own orientation (0..1). */
export interface ToolHandlers {
  onDraw(page: number, points: Point[]): void;
  onPlaceText(page: number, at: Point): void;
  onErase(page: number, at: Point): void;
  onTextCommit(id: string, text: string, size: { w: number; h: number }): void;
  onTextMove(id: string, topLeft: Point): void;
  onEditText(id: string): void;
}
