import { activeAnnotations, newerTags, type CatalogEntry, type GlimmarkDoc } from "@glimmark/core";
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
  /** Only documents with this tag (matched case blind). */
  tag?: string,
): LibraryEntry[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const wanted = tag?.toLocaleLowerCase();
  const shown = entries.filter((e) => {
    const tags = (e.tags ?? []).map((t) => t.toLocaleLowerCase());
    if (wanted && !tags.includes(wanted)) return false;
    const text = [e.name, ...tags].join(" ").toLocaleLowerCase();
    return words.every((w) => text.includes(w));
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

/** A highlight (or note) that matched a search across the whole library. */
export interface HighlightHit {
  entry: LibraryEntry;
  annotationId: string;
  page: number;
  /** The marked text, or the words of a text box. */
  quote: string;
  note?: string;
  color: string;
}

/**
 * Highlights and notes in every document that contain each word of `query` (case blind), newest
 * documents first and in page order within a document. At most `limit` hits.
 */
export function searchHighlights(
  query: string,
  docs: { entry: LibraryEntry; doc: GlimmarkDoc }[],
  limit = 50,
): HighlightHit[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hits: HighlightHit[] = [];
  const ordered = [...docs].sort((a, b) => b.entry.openedAt - a.entry.openedAt);
  for (const { entry, doc } of ordered) {
    const annotations = activeAnnotations(doc).sort((a, b) => a.page - b.page);
    for (const a of annotations) {
      const quote = (a.quote || a.text || "").replace(/\s+/g, " ").trim();
      const haystack = `${quote} ${a.note ?? ""}`.toLocaleLowerCase();
      if (!quote && !a.note) continue;
      if (!words.every((w) => haystack.includes(w))) continue;
      hits.push({
        entry,
        annotationId: a.id,
        page: a.page,
        quote,
        ...(a.note ? { note: a.note } : {}),
        color: a.color,
      });
      if (hits.length >= limit) return hits;
    }
  }
  return hits;
}

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 40;

/** Tags typed as "work, to read": trimmed, collapsed, without repeats (case blind), capped. */
export function cleanTags(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(",")) {
    const tag = part.replace(/\s+/g, " ").trim().slice(0, MAX_TAG_LENGTH).trim();
    const key = tag.toLocaleLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length === MAX_TAGS) break;
  }
  return tags;
}

/** Every tag used in the library, once each, alphabetically. */
export function libraryTags(entries: LibraryEntry[]): string[] {
  const byKey = new Map<string, string>();
  for (const e of entries) {
    for (const t of e.tags ?? [])
      if (!byKey.has(t.toLocaleLowerCase())) byKey.set(t.toLocaleLowerCase(), t);
  }
  return [...byKey.values()].sort((a, b) => collator.compare(a, b));
}

/** This device's documents as its catalog lists them for other devices. */
export function toCatalogEntry(e: LibraryEntry): CatalogEntry {
  return {
    fingerprint: e.id,
    name: e.name,
    numPages: e.numPages,
    page: e.page,
    openedAt: e.openedAt,
    ...(e.tagsAt !== undefined ? { tags: e.tags ?? [], tagsAt: e.tagsAt } : {}),
  };
}

/** The documents whose tags another device changed more recently, with those tags in place. */
export function withSyncedTags(
  entries: LibraryEntry[],
  shelf: ReadonlyMap<string, CatalogEntry>,
): LibraryEntry[] {
  const changed: LibraryEntry[] = [];
  for (const entry of entries) {
    const newer = newerTags(entry.tagsAt, shelf.get(entry.id));
    if (!newer) continue;
    const next: LibraryEntry = { ...entry, tags: newer.tags, tagsAt: newer.tagsAt };
    if (newer.tags.length === 0) delete next.tags;
    changed.push(next);
  }
  return changed;
}
