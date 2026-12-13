import { describe, expect, it } from "vitest";
import { resolveKey, typingTarget, type KeyLike } from "./keymap";

const key = (k: string, mods: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});
const plain = (k: string, selected = false) => resolveKey(key(k), selected);
const ctrl = (k: string) => resolveKey(key(k, { ctrlKey: true }), false);

describe("page keys", () => {
  it("moves by page with arrows, Page Up and Page Down, and to the ends with Home and End", () => {
    expect(plain("PageDown")).toEqual({ type: "page", to: "next" });
    expect(plain("ArrowRight")).toEqual({ type: "page", to: "next" });
    expect(plain("PageUp")).toEqual({ type: "page", to: "previous" });
    expect(plain("ArrowLeft")).toEqual({ type: "page", to: "previous" });
    expect(plain("Home")).toEqual({ type: "page", to: "first" });
    expect(plain("End")).toEqual({ type: "page", to: "last" });
  });

  it("leaves up and down alone so the page scrolls", () => {
    expect(plain("ArrowUp")).toBeUndefined();
    expect(plain("ArrowDown")).toBeUndefined();
    expect(plain(" ")).toBeUndefined();
  });
});

describe("tools and view", () => {
  it("picks tools by letter, in either case", () => {
    expect(plain("h")).toEqual({ type: "tool", tool: "highlight" });
    expect(plain("D")).toEqual({ type: "tool", tool: "draw" });
    expect(plain("t")).toEqual({ type: "tool", tool: "text" });
    expect(plain("e")).toEqual({ type: "tool", tool: "erase" });
  });

  it("bookmarks the page with B", () => {
    expect(plain("b")).toEqual({ type: "bookmark" });
    expect(plain("B")).toEqual({ type: "bookmark" });
  });

  it("rotates with R, the other way with Shift+R", () => {
    expect(plain("r")).toEqual({ type: "rotate", direction: 1 });
    expect(resolveKey(key("R", { shiftKey: true }), false)).toEqual({
      type: "rotate",
      direction: -1,
    });
  });

  it("zooms with plain + - 0 as well as with Ctrl", () => {
    expect(plain("+")).toEqual({ type: "zoom", direction: 1 });
    expect(plain("=")).toEqual({ type: "zoom", direction: 1 });
    expect(plain("-")).toEqual({ type: "zoom", direction: -1 });
    expect(plain("0")).toEqual({ type: "zoom-actual" });
    expect(ctrl("+")).toEqual({ type: "zoom", direction: 1 });
    expect(ctrl("-")).toEqual({ type: "zoom", direction: -1 });
    expect(ctrl("0")).toEqual({ type: "zoom-actual" });
  });

  it("opens help with ? and handles Escape", () => {
    expect(plain("?")).toEqual({ type: "help" });
    expect(plain("Escape")).toEqual({ type: "escape" });
  });
});

describe("Ctrl shortcuts", () => {
  it("covers find, go to page, save, print and rotate", () => {
    expect(ctrl("f")).toEqual({ type: "find" });
    expect(ctrl("G")).toEqual({ type: "go-to-page-box" });
    expect(ctrl("s")).toEqual({ type: "save" });
    expect(ctrl("p")).toEqual({ type: "print" });
    expect(ctrl("]")).toEqual({ type: "rotate", direction: 1 });
    expect(ctrl("[")).toEqual({ type: "rotate", direction: -1 });
  });

  it("never claims browser shortcuts it does not use", () => {
    expect(ctrl("c")).toBeUndefined();
    expect(ctrl("r")).toBeUndefined();
    expect(ctrl("h")).toBeUndefined();
  });

  it("ignores Alt combinations such as Alt+Left (browser back)", () => {
    expect(resolveKey(key("ArrowLeft", { altKey: true }), false)).toBeUndefined();
  });
});

describe("colors", () => {
  it("pick a highlight color only while text is selected", () => {
    expect(plain("2", true)).toEqual({ type: "color", color: "green" });
    expect(plain("4", true)).toEqual({ type: "color", color: "pink" });
    expect(plain("2", false)).toBeUndefined();
  });
});

describe("typingTarget", () => {
  it("is true inside fields, menus, dialogs and sliders", () => {
    const input = document.createElement("input");
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    const item = document.createElement("button");
    menu.append(item);
    const dialog = document.createElement("dialog");
    const inner = document.createElement("button");
    dialog.append(inner);
    for (const el of [input, item, inner]) {
      document.body.append(el.parentElement ?? el);
      expect(typingTarget(el)).toBe(true);
    }
  });

  it("is false on ordinary buttons and the page", () => {
    const button = document.createElement("button");
    document.body.append(button);
    expect(typingTarget(button)).toBe(false);
    expect(typingTarget(document.body)).toBe(false);
    expect(typingTarget(null)).toBe(false);
  });
});
