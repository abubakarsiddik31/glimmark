import type { HighlightColor } from "@glimmark/core";
import type { Tool } from "@glimmark/viewer";

export type KeyAction =
  | { type: "find" }
  | { type: "print" }
  | { type: "save" }
  | { type: "go-to-page-box" }
  | { type: "zoom"; direction: 1 | -1 }
  | { type: "zoom-actual" }
  | { type: "rotate"; direction: 1 | -1 }
  | { type: "page"; to: "next" | "previous" | "first" | "last" }
  | { type: "tool"; tool: Exclude<Tool, "select"> }
  | { type: "color"; color: HighlightColor }
  | { type: "help" }
  | { type: "bookmark" }
  | { type: "escape" };

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const COLOR_KEYS: Record<string, HighlightColor> = {
  "1": "yellow",
  "2": "green",
  "3": "blue",
  "4": "pink",
  "5": "orange",
};

const TOOL_KEYS: Record<string, Exclude<Tool, "select">> = {
  h: "highlight",
  d: "draw",
  t: "text",
  e: "erase",
};

/**
 * What a key press means in the reader, or undefined when it means nothing here (so the browser
 * keeps it). `hasSelection` decides whether 1–5 pick a highlight color. Typing in a field is
 * filtered out by the caller.
 */
export function resolveKey(e: KeyLike, hasSelection: boolean): KeyAction | undefined {
  if (e.altKey) return undefined;

  if (e.ctrlKey || e.metaKey) {
    switch (e.key.toLowerCase()) {
      case "f":
        return { type: "find" };
      case "p":
        return { type: "print" };
      case "s":
        return { type: "save" };
      case "g":
        return { type: "go-to-page-box" };
      case "=":
      case "+":
        return { type: "zoom", direction: 1 };
      case "-":
        return { type: "zoom", direction: -1 };
      case "0":
        return { type: "zoom-actual" };
      case "[":
        return { type: "rotate", direction: -1 };
      case "]":
        return { type: "rotate", direction: 1 };
      default:
        return undefined;
    }
  }

  switch (e.key) {
    case "ArrowRight":
    case "PageDown":
      return { type: "page", to: "next" };
    case "ArrowLeft":
    case "PageUp":
      return { type: "page", to: "previous" };
    case "Home":
      return { type: "page", to: "first" };
    case "End":
      return { type: "page", to: "last" };
    case "Escape":
      return { type: "escape" };
    case "?":
      return { type: "help" };
    case "+":
    case "=":
      return { type: "zoom", direction: 1 };
    case "-":
    case "_":
      return { type: "zoom", direction: -1 };
    case "0":
      return { type: "zoom-actual" };
  }

  const lower = e.key.toLowerCase();
  if (lower === "r") return { type: "rotate", direction: e.shiftKey ? -1 : 1 };
  if (lower === "b" && !e.shiftKey) return { type: "bookmark" };
  const tool = TOOL_KEYS[lower];
  if (tool && !e.shiftKey) return { type: "tool", tool };
  const color = COLOR_KEYS[e.key];
  if (color && hasSelection) return { type: "color", color };
  return undefined;
}

/** True when keystrokes belong to the control that has focus, not to the reader. */
export function typingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return !!target.closest(
    'input, textarea, select, dialog, [role="menu"], [role="tablist"], [role="slider"]',
  );
}
