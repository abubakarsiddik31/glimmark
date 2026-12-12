import { findAll } from "@glimmark/core";
import type { FindOptions } from "./types";

/** Matches are painted with the CSS Custom Highlight API, so the text layer's DOM is never modified. */
const registry = new Map<number, { all: Range[]; active?: Range }>();

function paint(): void {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  const all = [...registry.values()].flatMap((entry) => entry.all);
  const active = [...registry.values()].flatMap((entry) => (entry.active ? [entry.active] : []));
  CSS.highlights.set("gm-find", new Highlight(...all));
  CSS.highlights.set("gm-find-active", new Highlight(...active));
}

export function clearMarks(page: number): void {
  if (registry.delete(page)) paint();
}

/**
 * Mark every match on one page. Text runs are joined with single spaces, the same rule used to
 * count matches. Returns the range of the active match, when this page has it.
 */
export function markPage(
  layer: HTMLElement,
  page: number,
  find: FindOptions | undefined,
  activeNth: number | undefined,
): Range | undefined {
  if (!find?.query) {
    clearMarks(page);
    return undefined;
  }

  // Recognized pages hold a space after each word so selections read naturally; matches are
  // counted on the words alone, joined by single spaces like the page text.
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement?.classList.contains("gm-ocr-gap")
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  const nodes: { node: Text; start: number }[] = [];
  let joined = "";
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n as Text).data;
    if (text === "") continue;
    if (nodes.length > 0) joined += " ";
    nodes.push({ node: n as Text, start: joined.length });
    joined += text;
  }

  const locate = (offset: number, preferEnd: boolean) => {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const entry = nodes[i]!;
      if (offset >= entry.start) {
        const local = Math.min(offset - entry.start, entry.node.data.length);
        // A match ending exactly at a boundary belongs to the earlier node.
        if (preferEnd && local === 0 && i > 0) {
          const prev = nodes[i - 1]!;
          return { node: prev.node, offset: prev.node.data.length };
        }
        return { node: entry.node, offset: local };
      }
    }
    return undefined;
  };

  const ranges: Range[] = [];
  let active: Range | undefined;
  findAll(joined, find.query, find.matchCase).forEach((start, nth) => {
    const from = locate(start, false);
    const to = locate(start + find.query.length, true);
    if (!from || !to) return;
    const range = document.createRange();
    range.setStart(from.node, from.offset);
    range.setEnd(to.node, to.offset);
    ranges.push(range);
    if (nth === activeNth) active = range;
  });

  registry.set(page, { all: ranges, active });
  paint();
  return active;
}
