import { addAnnotation, emptyDoc, removeAnnotation, updateAnnotation } from "@glimmark/core";
import { describe, expect, it } from "vitest";
import {
  arrangeLibrary,
  cleanName,
  cleanTags,
  libraryTags,
  progressOf,
  searchHighlights,
  toCatalogEntry,
  withSyncedTags,
} from "./libraryModel";
import type { LibraryEntry } from "./storage";

const entry = (name: string, page: number, numPages: number, openedAt: number): LibraryEntry => ({
  id: name,
  name,
  page,
  numPages,
  openedAt,
});

const books = [
  entry("Deep Work", 5, 10, 300),
  entry("atomic habits", 1, 100, 100),
  entry("Eloge de la lenteur", 100, 100, 200),
  entry("Chapter 10 notes", 3, 40, 50),
  entry("Chapter 2 notes", 40, 40, 60),
];
const names = (list: LibraryEntry[]) => list.map((e) => e.name);

describe("progressOf", () => {
  it("is 0 on the first page and 100 on the last", () => {
    expect(progressOf({ page: 1, numPages: 50 })).toBe(0);
    expect(progressOf({ page: 50, numPages: 50 })).toBe(100);
    expect(progressOf({ page: 26, numPages: 51 })).toBe(50);
  });

  it("copes with one-page and out-of-range documents", () => {
    expect(progressOf({ page: 1, numPages: 1 })).toBe(100);
    expect(progressOf({ page: 9, numPages: 4 })).toBe(100);
    expect(progressOf({ page: 1, numPages: 0 })).toBe(0);
  });
});

describe("arrangeLibrary", () => {
  it("sorts by most recently opened by default", () => {
    expect(names(arrangeLibrary(books, "", "recent"))[0]).toBe("Deep Work");
    expect(names(arrangeLibrary(books, "", "recent")).at(-1)).toBe("Chapter 10 notes");
  });

  it("sorts titles the way people read them: ignoring case, numbers by value", () => {
    expect(names(arrangeLibrary(books, "", "title"))).toEqual([
      "atomic habits",
      "Chapter 2 notes",
      "Chapter 10 notes",
      "Deep Work",
      "Eloge de la lenteur",
    ]);
  });

  it("puts the furthest along first when sorting by progress", () => {
    const order = names(arrangeLibrary(books, "", "progress"));
    expect(order.slice(0, 2)).toEqual(["Eloge de la lenteur", "Chapter 2 notes"]);
    expect(order.at(-1)).toBe("atomic habits");
  });

  it("filters on every word, ignoring case", () => {
    expect(names(arrangeLibrary(books, "NOTES chapter", "recent"))).toEqual([
      "Chapter 2 notes",
      "Chapter 10 notes",
    ]);
    expect(arrangeLibrary(books, "zzz", "recent")).toEqual([]);
  });

  it("does not reorder the list it was given", () => {
    const before = names(books);
    arrangeLibrary(books, "", "title");
    expect(names(books)).toEqual(before);
  });
});

describe("cleanName", () => {
  it("trims and collapses whitespace", () => {
    expect(cleanName("  My   book \n", "x")).toBe("My book");
  });
  it("falls back when nothing is left", () => {
    expect(cleanName("   ", "Untitled")).toBe("Untitled");
  });
});

describe("searchHighlights", () => {
  const mark =
    (fp: string, id: string, page: number, quote: string) =>
    (doc = emptyDoc(fp)) =>
      addAnnotation(doc, { id, page, rects: [], quote, color: "green" }, "pc", page);
  const novel = entry("Novel", 1, 300, 200);
  const paper = entry("Paper", 1, 12, 100);
  let novelDoc = mark("Novel", "n1", 40, "The sea was   calm")();
  novelDoc = mark("Novel", "n2", 3, "Calm before the storm")(novelDoc);
  novelDoc = updateAnnotation(novelDoc, "n2", { note: "foreshadowing" }, "pc", 9);
  let paperDoc = mark("Paper", "p1", 2, "calm results")();
  paperDoc = removeAnnotation(mark("Paper", "p2", 5, "calm deleted")(paperDoc), "p2", "pc", 9);
  const docs = [
    { entry: paper, doc: paperDoc },
    { entry: novel, doc: novelDoc },
  ];

  it("finds every word in quotes and notes, newest document first, then by page", () => {
    const hits = searchHighlights("CALM", docs);
    expect(hits.map((h) => `${h.entry.name}:${h.page}`)).toEqual([
      "Novel:3",
      "Novel:40",
      "Paper:2",
    ]);
    expect(hits[1]!.quote).toBe("The sea was calm");
    expect(searchHighlights("calm foreshadow", docs).map((h) => h.annotationId)).toEqual(["n2"]);
  });

  it("skips deleted marks, empty searches, and stops at the limit", () => {
    expect(searchHighlights("deleted", docs)).toEqual([]);
    expect(searchHighlights("   ", docs)).toEqual([]);
    expect(searchHighlights("calm", docs, 2)).toHaveLength(2);
  });
});

describe("tags", () => {
  it("are cleaned from a comma-separated list", () => {
    expect(cleanTags(" work ,  to   read, Work,, ")).toEqual(["work", "to read"]);
    expect(cleanTags("")).toEqual([]);
    expect(cleanTags(Array.from({ length: 30 }, (_, i) => `t${i}`).join(","))).toHaveLength(20);
    expect(cleanTags("x".repeat(60))[0]).toHaveLength(40);
  });

  it("are listed once each, alphabetically", () => {
    const tagged = [
      { ...entry("A", 1, 2, 1), tags: ["work", "Later"] },
      { ...entry("B", 1, 2, 2), tags: ["Work"] },
      entry("C", 1, 2, 3),
    ];
    expect(libraryTags(tagged)).toEqual(["Later", "work"]);
  });

  it("filter the library and match a search", () => {
    const tagged = [
      { ...entry("Deep Work", 1, 2, 1), tags: ["career"] },
      { ...entry("Novel", 1, 2, 2), tags: ["fiction"] },
    ];
    expect(names(arrangeLibrary(tagged, "", "recent", "FICTION"))).toEqual(["Novel"]);
    expect(names(arrangeLibrary(tagged, "career", "recent"))).toEqual(["Deep Work"]);
    expect(names(arrangeLibrary(tagged, "", "recent", "none"))).toEqual([]);
  });
});

describe("synced tags", () => {
  const remote = (id: string, tags: string[], tagsAt: number) =>
    [id, { ...toCatalogEntry(entry(id, 1, 2, 1)), tags, tagsAt }] as const;

  it("are published only once they have been set here", () => {
    expect(toCatalogEntry(entry("A", 1, 2, 1))).not.toHaveProperty("tags");
    const cleared = { ...entry("A", 1, 2, 1), tagsAt: 4 };
    expect(toCatalogEntry(cleared)).toMatchObject({ tags: [], tagsAt: 4 });
  });

  it("replace this device's when another device changed them later", () => {
    const mine = [
      { ...entry("A", 1, 2, 1), tags: ["mine"], tagsAt: 5 },
      { ...entry("B", 1, 2, 1), tags: ["mine"], tagsAt: 5 },
      entry("C", 1, 2, 1),
    ];
    const shelf = new Map([
      remote("A", ["theirs"], 9),
      remote("B", ["older"], 3),
      remote("C", [], 7),
    ]);
    const changed = withSyncedTags(mine, shelf);
    expect(changed.map((e) => [e.id, e.tags, e.tagsAt])).toEqual([
      ["A", ["theirs"], 9],
      ["C", undefined, 7],
    ]);
    // Applying them leaves nothing more to take.
    const applied = mine.map((e) => changed.find((c) => c.id === e.id) ?? e);
    expect(withSyncedTags(applied, shelf)).toEqual([]);
  });
});
