import { describe, expect, it } from "vitest";
import { arrangeLibrary, cleanName, progressOf } from "./libraryModel";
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
