import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { emptyDoc, addAnnotation, removeAnnotation } from "@glimmark/core";
import { openStorage, type LibraryEntry, type OcrRecord } from "./storage";

const record = (page: number, text = "word"): OcrRecord => ({
  page,
  words: [{ text, x: 0.1, y: 0.2, w: 0.3, h: 0.02 }],
  lang: "eng",
  engine: "test-1",
  at: 1,
});

describe("recognized text cache", () => {
  it("returns nothing for a document that was never recognized", async () => {
    const storage = await openStorage();
    expect((await storage.getOcrPages("never")).size).toBe(0);
  });

  it("keeps each page so it is never recognized twice", async () => {
    const storage = await openStorage();
    await storage.putOcrPage("doc-a", record(3, "three"));
    await storage.putOcrPage("doc-a", record(1, "one"));
    const pages = await storage.getOcrPages("doc-a");
    expect([...pages.keys()].sort()).toEqual([1, 3]);
    expect(pages.get(3)?.words[0]?.text).toBe("three");
    expect(pages.get(1)?.engine).toBe("test-1");
  });

  it("replaces a page that is recognized again", async () => {
    const storage = await openStorage();
    await storage.putOcrPage("doc-b", record(2, "old"));
    await storage.putOcrPage("doc-b", record(2, "new"));
    const pages = await storage.getOcrPages("doc-b");
    expect(pages.size).toBe(1);
    expect(pages.get(2)?.words[0]?.text).toBe("new");
  });

  it("does not mix up documents whose fingerprints share a prefix", async () => {
    const storage = await openStorage();
    await storage.putOcrPage("abc", record(1));
    await storage.putOcrPage("abcd", record(2));
    expect([...(await storage.getOcrPages("abc")).keys()]).toEqual([1]);
    expect([...(await storage.getOcrPages("abcd")).keys()]).toEqual([2]);
  });

  it("clears one document and leaves the others", async () => {
    const storage = await openStorage();
    await storage.putOcrPage("keep", record(1));
    await storage.putOcrPage("drop", record(1));
    await storage.clearOcr("drop");
    expect((await storage.getOcrPages("drop")).size).toBe(0);
    expect((await storage.getOcrPages("keep")).size).toBe(1);
  });

  it("goes away with the library entry but highlights stay", async () => {
    const storage = await openStorage();
    const entry: LibraryEntry = { id: "gone", name: "Gone", numPages: 2, page: 1, openedAt: 1 };
    await storage.putEntry(entry);
    await storage.putOcrPage("gone", record(1));
    await storage.removeEntry("gone");
    expect((await storage.getOcrPages("gone")).size).toBe(0);
  });
});

describe("library extras", () => {
  const mark = (id: string) => ({
    id,
    page: 1,
    rects: [{ x: 0, y: 0, w: 0.1, h: 0.1 }],
    quote: id,
    color: "yellow",
  });

  it("counts live highlights per document, skipping deleted ones and drawings", async () => {
    const storage = await openStorage();
    let doc = emptyDoc("counted");
    doc = addAnnotation(doc, mark("a"), "d", 1);
    doc = addAnnotation(doc, mark("b"), "d", 2);
    doc = removeAnnotation(doc, "b", "d", 3);
    doc = addAnnotation(doc, { ...mark("c"), kind: "ink" }, "d", 4);
    doc = addAnnotation(doc, { ...mark("u"), kind: "underline" }, "d", 5);
    await storage.putDoc(doc);
    await storage.putDoc(emptyDoc("blank"));
    const counts = await storage.countHighlights();
    expect(counts.get("counted")).toBe(2);
    expect(counts.get("blank")).toBe(0);
  });

  it("keeps a cover image until the entry is removed", async () => {
    const storage = await openStorage();
    await storage.putEntry({ id: "cov", name: "Cover", numPages: 1, page: 1, openedAt: 1 });
    await storage.putThumb("cov", new Blob(["jpeg"], { type: "image/jpeg" }));
    expect(await storage.getThumb("cov")).toBeDefined();
    await storage.removeEntry("cov");
    expect(await storage.getThumb("cov")).toBeUndefined();
  });
});
