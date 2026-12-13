import { describe, expect, it } from "vitest";
import {
  bookmarkId,
  bookmarkOnPage,
  liveBookmarks,
  renameBookmark,
  toggleBookmark,
} from "./highlights";
import { emptyDoc, mergeDocs } from "./merge";

describe("bookmarks", () => {
  it("toggle on and off a page, leaving a tombstone that syncs", () => {
    const on = toggleBookmark(emptyDoc("fp"), 5, "pc", 1);
    expect(bookmarkOnPage(on, 5)?.page).toBe(5);
    const off = toggleBookmark(on, 5, "pc", 2);
    expect(bookmarkOnPage(off, 5)).toBeUndefined();
    expect(off.bookmarks[bookmarkId(5)]?.deleted).toBe(true);
    expect(bookmarkOnPage(toggleBookmark(off, 5, "pc", 3), 5)).toBeDefined();
  });

  it("list live bookmarks in page order", () => {
    let doc = emptyDoc("fp");
    for (const p of [9, 2, 4]) doc = toggleBookmark(doc, p, "pc", p);
    doc = toggleBookmark(doc, 4, "pc", 10);
    expect(liveBookmarks(doc).map((b) => b.page)).toEqual([2, 9]);
  });

  it("are one bookmark when two devices mark the same page", () => {
    const pc = toggleBookmark(emptyDoc("fp"), 7, "pc", 1);
    const phone = toggleBookmark(emptyDoc("fp"), 7, "phone", 2);
    expect(liveBookmarks(mergeDocs(pc, phone))).toHaveLength(1);
    const removed = toggleBookmark(phone, 7, "phone", 3);
    expect(liveBookmarks(mergeDocs(pc, removed))).toHaveLength(0);
  });

  it("can be named, and an empty name clears it", () => {
    let doc = toggleBookmark(emptyDoc("fp"), 3, "pc", 1);
    doc = renameBookmark(doc, bookmarkId(3), "  Chapter   two ", "pc", 2);
    expect(bookmarkOnPage(doc, 3)?.label).toBe("Chapter two");
    doc = renameBookmark(doc, bookmarkId(3), "", "pc", 3);
    expect(bookmarkOnPage(doc, 3)).not.toHaveProperty("label");
    expect(renameBookmark(doc, "nope", "x", "pc", 4)).toBe(doc);
  });
});
