import { hitTestAnnotation, unrotatePoint, type Annotation, type Rotation } from "@glimmark/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageView } from "./PageView";
import { firstPageSize, type LoadedPdf } from "./pdf";
import { readSelection, type SelectionInfo } from "./selection";
import type { FindOptions, Layout, Pen, Tool, ToolHandlers, ZoomSetting } from "./types";

export interface DocumentViewProps {
  pdf: LoadedPdf;
  zoom: ZoomSetting;
  rotation: Rotation;
  layout: Layout;
  /** In two-page layout, show the first page alone (like a book cover). */
  cover: boolean;
  annotations: Annotation[];
  activeId?: string;
  editingId?: string;
  tool: Tool;
  pen: Pen;
  handlers: ToolHandlers;
  find?: FindOptions;
  /** Page to show when the document opens. */
  initialPage?: number;
  /** Change `nonce` to scroll to `page`. */
  goTo?: { page: number; nonce: number };
  onPageChange(page: number): void;
  /** The scale actually in use, which differs from `zoom` when fitting. */
  onScale(scale: number): void;
  /** Ctrl+wheel or a pinch asks for this scale. */
  onZoomTo(scale: number): void;
  onSelection(selection: SelectionInfo | null): void;
  /** A click on an annotation, or on blank page (undefined). */
  onAnnotationClick(id: string | undefined): void;
}

const GAP = 16;
const PAD = 16;

export function DocumentView({
  pdf,
  zoom,
  rotation,
  layout,
  cover,
  annotations,
  activeId,
  editingId,
  tool,
  pen,
  handlers,
  find,
  initialPage = 1,
  goTo,
  onPageChange,
  onScale,
  onZoomTo,
  onSelection,
  onAnnotationClick,
}: DocumentViewProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const attach = useCallback((el: HTMLDivElement | null) => {
    rootRef.current = el;
    setRoot(el);
  }, []);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [sizes, setSizes] = useState<Record<number, { w: number; h: number }>>({});
  const [firstSize, setFirstSize] = useState({ w: 612, h: 792 });
  const reported = useRef(initialPage);
  const restored = useRef(false);

  useEffect(() => {
    let live = true;
    void firstPageSize(pdf).then((s) => live && setFirstSize(s));
    return () => {
      live = false;
    };
  }, [pdf]);

  // Track the visible area so "fit" zoom can follow it.
  useEffect(() => {
    if (!root) return;
    const ro = new ResizeObserver(() => setBox({ w: root.clientWidth, h: root.clientHeight }));
    ro.observe(root);
    return () => ro.disconnect();
  }, [root]);

  const columns = layout === "two" ? 2 : 1;
  const turned = rotation % 180 !== 0;
  const pageW = turned ? firstSize.h : firstSize.w;
  const pageH = turned ? firstSize.w : firstSize.h;
  const fitWidth = Math.max(0.1, (box.w - PAD * 2 - GAP * (columns - 1)) / columns / pageW);
  const fitPage = Math.min(fitWidth, Math.max(0.1, (box.h - PAD * 2) / pageH));
  const scale =
    Math.floor(
      (zoom.mode === "custom" ? zoom.scale : zoom.mode === "fit-width" ? fitWidth : fitPage) * 1000,
    ) / 1000;
  const scaleRef = useRef(scale);

  useEffect(() => {
    scaleRef.current = scale;
    if (box.w > 0) onScale(scale);
  }, [scale, box.w, onScale]);

  const onMeasured = useCallback((page: number, size: { w: number; h: number }) => {
    setSizes((prev) => {
      const old = prev[page];
      return old && old.w === size.w && old.h === size.h ? prev : { ...prev, [page]: size };
    });
  }, []);

  const scrollToPage = useCallback((page: number) => {
    const container = rootRef.current;
    const el = container?.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (el && container) container.scrollTop = Math.max(0, el.offsetTop - PAD);
  }, []);

  // Restore position once, after the first layout.
  useEffect(() => {
    if (!root || restored.current || box.w === 0) return;
    restored.current = true;
    scrollToPage(initialPage);
  }, [root, box.w, initialPage, scrollToPage]);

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
      timer = setTimeout(() => onSelection(readSelection(root, rotation)), 120);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [root, rotation, onSelection]);

  // Ctrl+wheel (also trackpad pinch) and two-finger pinch zoom.
  useEffect(() => {
    if (!root) return;
    let lastWheel = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const now = e.timeStamp;
      if (now - lastWheel < 40) return;
      lastWheel = now;
      onZoomTo(scaleRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    };

    const touches = new Map<number, { x: number; y: number }>();
    let startDistance = 0;
    let startScale = 1;
    const distance = () => {
      const [a, b] = [...touches.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        startDistance = distance();
        startScale = scaleRef.current;
      }
    };
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2 && startDistance > 0) {
        onZoomTo(startScale * (distance() / startDistance));
      }
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) startDistance = 0;
    };

    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("pointerdown", down);
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", up);
    };
  }, [root, onZoomTo]);

  const byPage = useMemo(() => {
    const map = new Map<number, Annotation[]>();
    for (const a of annotations) map.set(a.page, [...(map.get(a.page) ?? []), a]);
    return map;
  }, [annotations]);

  const onFindActive = useCallback((range: Range) => {
    const container = rootRef.current;
    if (!container) return;
    const r = range.getBoundingClientRect();
    const c = container.getBoundingClientRect();
    if (r.top < c.top + 60 || r.bottom > c.bottom - 60) {
      container.scrollTop += r.top - c.top - c.height / 3;
    }
    if (r.left < c.left || r.right > c.right) container.scrollLeft += r.left - c.left - 80;
  }, []);

  function onClick(e: React.MouseEvent) {
    if (tool !== "select" && tool !== "highlight") return;
    if (!document.getSelection()?.isCollapsed) return;
    const pageEl = (e.target as HTMLElement).closest<HTMLElement>("[data-page]");
    if (!pageEl) return onAnnotationClick(undefined);
    const page = Number(pageEl.dataset.page);
    const size = sizes[page] ?? firstSize;
    const rect = pageEl.getBoundingClientRect();
    const at = unrotatePoint(
      { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height },
      rotation,
    );
    const hit = [...(byPage.get(page) ?? [])]
      .reverse()
      .find((a) => hitTestAnnotation(a, at, 0.01, size.h / size.w));
    onAnnotationClick(hit?.id);
  }

  return (
    <div
      ref={attach}
      className="gm-doc"
      data-layout={layout}
      data-cover={cover}
      data-tool={tool}
      tabIndex={0}
      aria-label="Document"
      onClick={onClick}
      style={{ ["--gm-gap" as string]: `${GAP}px`, ["--gm-pad" as string]: `${PAD}px` }}
    >
      {Array.from({ length: pdf.numPages }, (_, i) => i + 1).map((n) => (
        <PageView
          key={n}
          pdf={pdf}
          pageNumber={n}
          scale={scale}
          rotation={rotation}
          size={sizes[n] ?? firstSize}
          annotations={byPage.get(n) ?? []}
          activeId={activeId}
          editingId={editingId}
          tool={tool}
          pen={pen}
          handlers={handlers}
          find={find}
          activeNth={find?.active?.page === n ? find.active.nth : undefined}
          root={root}
          onMeasured={onMeasured}
          onFindActive={onFindActive}
        />
      ))}
    </div>
  );
}
