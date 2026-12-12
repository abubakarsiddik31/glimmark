import type { LibraryEntry } from "./storage";

export type SortKey = "recent" | "title" | "progress";

export const SORT_LABELS: Record<SortKey, string> = {
  recent: "Recently opened",
  title: "Title",
  progress: "Progress",
};

/** How far through the document the reader is, 0..100. */
export function progressOf(entry: Pick<LibraryEntry, "page" | "numPages">): number {
  if (entry.numPages < 1) return 0;
  if (entry.numPages === 1) return 100;
  return Math.round(((Math.min(entry.page, entry.numPages) - 1) / (entry.numPages - 1)) * 100);
}

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** Entries matching every word of `query` (case blind), in the requested order. */
export function arrangeLibrary(
  entries: LibraryEntry[],
  query: string,
  sort: SortKey,
): LibraryEntry[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter((e) => {
    const name = e.name.toLocaleLowerCase();
    return words.every((w) => name.includes(w));
  });
  switch (sort) {
    case "title":
      return shown.sort((a, b) => collator.compare(a.name, b.name) || b.openedAt - a.openedAt);
    case "progress":
      // Furthest along first: what you're in the middle of rises to the top.
      return shown.sort((a, b) => progressOf(b) - progressOf(a) || b.openedAt - a.openedAt);
    default:
      return shown.sort((a, b) => b.openedAt - a.openedAt);
  }
}

/** A name that is safe to keep: trimmed, collapsed, never empty. */
export function cleanName(raw: string, fallback: string): string {
  const name = raw.replace(/\s+/g, " ").trim();
  return name || fallback;
}
