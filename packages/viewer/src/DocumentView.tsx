import type { Annotation } from "@glimmark/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageView } from "./PageView";
import type { LoadedPdf } from "./pdf";
import { readSelection, type SelectionInfo } from "./selection";

export interface DocumentViewProps {
  pdf: LoadedPdf;
  scale: number;
  annotations: Annotation[];
  activeId?: string;
  /** Page to show when the document opens. */
  initialPage?: number;
  /** Change `nonce` to scroll to `page`. */
  goTo?: { page: number; nonce: number };
  onPageChange(page: number): void;
  onSelection(selection: SelectionInfo | null): void;
  /** Called with the highlight under a click, or undefined for a click on blank page. */
  onHighlightClick(id: string | undefined): void;
}

const GAP = 16;

export function DocumentView({
  pdf,
  scale,
  annotations,
  activeId,
  initialPage = 1,
  goTo,
  onPageChange,
  onSelection,
  onHighlightClick,
}: DocumentViewProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const attach = useCallback((el: HTMLDivElement | null) => {
    rootRef.current = el;
    setRoot(el);
  }, []);
  const [sizes, setSizes] = useState<Record<number, { w: number; h: number }>>({});
  const [firstSize, setFirstSize] = useState({ w: 612, h: 792 });
  const reported = useRef(initialPage);
  const restored = useRef(false);

  useEffect(() => {
    let live = true;
    void pdf.doc.getPage(1).then((p) => {
      if (!live) return;
      const v = p.getViewport({ scale: 1 });
      setFirstSize({ w: v.width, h: v.height });
    });
    return () => {
      live = false;
    };
  }, [pdf]);

  const onMeasured = useCallback((page: number, size: { w: number; h: number }) => {
    setSizes((prev) => {
      const old = prev[page];
      return old && old.w === size.w && old.h === size.h ? prev : { ...prev, [page]: size };
    });
  }, []);

  const pageEls = useCallback(
    (page: number) => root?.querySelector<HTMLElement>(`[data-page="${page}"]`) ?? null,
    [root],
  );

  const scrollToPage = useCallback(
    (page: number) => {
      const container = rootRef.current;
      const el = pageEls(page);
      if (el && container) container.scrollTop = el.offsetTop - container.offsetTop - GAP;
    },
    [pageEls],
  );

  // Restore position once, after the first layout.
  useEffect(() => {
    if (!root || restored.current) return;
    restored.current = true;
    scrollToPage(initialPage);
  }, [root, initialPage, scrollToPage]);

  useEffect(() => {
    if (goTo) scrollToPage(goTo.page);
    // Only a new nonce should trigger a scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo?.nonce]);

  // Report the page the reader is on.
  useEffect(() => {
    if (!root) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const probe = root.getBoundingClientRect().top + root.clientHeight * 0.35;
      let current = 1;
      for (const el of root.querySelectorAll<HTMLElement>("[data-page]")) {
        if (el.getBoundingClientRect().top <= probe) current = Number(el.dataset.page);
        else break;
      }
      if (current !== reported.current) {
        reported.current = current;
        onPageChange(current);
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      root.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [root, onPageChange]);

  // Turn text selection into highlight candidates.
  useEffect(() => {
    if (!root) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(() => onSelection(readSelection(root)), 120);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [root, onSelection]);

  const byPage = useMemo(() => {
    const map = new Map<number, Annotation[]>();
    for (const a of annotations) map.set(a.page, [...(map.get(a.page) ?? []), a]);
    return map;
  }, [annotations]);

  function onClick(e: React.MouseEvent) {
    if (!document.getSelection()?.isCollapsed) return;
    const pageEl = (e.target as HTMLElement).closest<HTMLElement>("[data-page]");
    if (!pageEl) return onHighlightClick(undefined);
    const box = pageEl.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    const hit = (byPage.get(Number(pageEl.dataset.page)) ?? []).find((a) =>
      a.rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h),
    );
    onHighlightClick(hit?.id);
  }

  return (
    <div
      ref={attach}
      className="gm-doc"
      tabIndex={0}
      aria-label="Document"
      onClick={onClick}
      style={{ ["--gm-gap" as string]: `${GAP}px` }}
    >
      {Array.from({ length: pdf.numPages }, (_, i) => i + 1).map((n) => (
        <PageView
          key={n}
          pdf={pdf}
          pageNumber={n}
          scale={scale}
          size={sizes[n] ?? firstSize}
          annotations={byPage.get(n) ?? []}
          activeId={activeId}
          root={root}
          onMeasured={onMeasured}
        />
      ))}
    </div>
  );
}
