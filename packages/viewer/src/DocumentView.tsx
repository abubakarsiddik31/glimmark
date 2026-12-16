import { hitTestAnnotation, unrotatePoint, type Annotation, type Rotation } from "@glimmark/core";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  /** How far down `initialPage` the reader was, 0..1. */
  initialOffset?: number;
  /** Change `nonce` to scroll to `page`. */
  goTo?: { page: number; nonce: number };
  /** The page being read and how far down it (0..1) the reading line is. */
  onPageChange(page: number, offset: number): void;
  /** The scale actually in use, which differs from `zoom` when fitting. */
  onScale(scale: number): void;
  /** Ctrl+wheel or a pinch asks for this scale. */
  onZoomTo(scale: number): void;
  onSelection(selection: SelectionInfo | null): void;
  /** A click on an annotation, or on blank page (undefined), and what made it: mouse, touch or pen. */
  onAnnotationClick(id: string | undefined, pointerType?: string): void;
}

const GAP = 16;
const PAD = 16;
/** The reading line: this fraction of the way down the window. Pages are counted from there. */
const PROBE = 0.35;
const NONE: Annotation[] = [];

interface Anchor {
  page: number;
  /** 0..1 down that page. */
  offset: number;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Which page the reading line is on, and how far down it. Pages are the container's children. */
function readAnchor(root: HTMLElement): Anchor | undefined {
  const kids = root.children;
  if (kids.length === 0) return undefined;
  const y = root.scrollTop + root.clientHeight * PROBE;
  let lo = 0;
  let hi = kids.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((kids[mid] as HTMLElement).offsetTop <= y) lo = mid;
    else hi = mid - 1;
  }
  // Side by side pages share a top: report the first of the row.
  while (
    lo > 0 &&
    (kids[lo - 1] as HTMLElement).offsetTop === (kids[lo] as HTMLElement).offsetTop
  ) {
    lo -= 1;
  }
  const el = kids[lo] as HTMLElement;
  return {
    page: Number(el.dataset.page),
    offset: clamp01((y - el.offsetTop) / (el.offsetHeight || 1)),
  };
}

/** Scroll so the reading line is on `anchor` again. Does nothing when it already is. */
function applyAnchor(root: HTMLElement, anchor: Anchor): void {
  const el = root.querySelector<HTMLElement>(`[data-page="${anchor.page}"]`);
  if (!el) return;
  const target = Math.max(
    0,
    Math.round(el.offsetTop + anchor.offset * el.offsetHeight - root.clientHeight * PROBE),
  );
  if (Math.abs(root.scrollTop - target) > 1) root.scrollTop = target;
}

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
  initialOffset = 0,
  goTo,
  onPageChange,
  onScale,
  onZoomTo,
  onSelection,
  onAnnotationClick,
}: DocumentViewProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const attach = useCallback((el: HTMLDivElement | null) => {
    rootRef.current = el;
    setRoot(el);
    // Measure straight away so the first page is laid out at the right size, not at a placeholder.
    if (el) setBox({ w: el.clientWidth, h: el.clientHeight });
  }, []);
  const [sizes, setSizes] = useState<Record<number, { w: number; h: number }>>({});
  const [firstSize, setFirstSize] = useState<{ w: number; h: number }>();
  const reported = useRef<Anchor>({ page: initialPage, offset: initialOffset });
  /** Where the reader is: kept current while they scroll, put back whenever the pages change size. */
  const anchor = useRef<Anchor>({ page: initialPage, offset: initialOffset });

  useEffect(() => {
    let live = true;
    void firstPageSize(pdf).then((s) => live && setFirstSize(s));
    return () => {
      live = false;
    };
  }, [pdf]);

  // Track the visible area so "fit" zoom follows it when a panel opens or the window is resized.
  useEffect(() => {
    if (!root) return;
    const ro = new ResizeObserver(() => {
      setBox((prev) =>
        prev.w === root.clientWidth && prev.h === root.clientHeight
          ? prev
          : { w: root.clientWidth, h: root.clientHeight },
      );
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [root]);

  const columns = layout === "two" ? 2 : 1;
  const turned = rotation % 180 !== 0;
  const first = firstSize ?? { w: 612, h: 792 };
  const pageW = turned ? first.h : first.w;
  const pageH = turned ? first.w : first.h;
  const fitWidth = Math.max(0.1, (box.w - PAD * 2 - GAP * (columns - 1)) / columns / pageW);
  const fitPage = Math.min(fitWidth, Math.max(0.1, (box.h - PAD * 2) / pageH));
  const scale =
    Math.floor(
      (zoom.mode === "custom" ? zoom.scale : zoom.mode === "fit-width" ? fitWidth : fitPage) * 1000,
    ) / 1000;
  const scaleRef = useRef(scale);
  // Pages are drawn once the area and the first page are measured, never at a placeholder size.
  const ready = box.w > 0 && firstSize !== undefined;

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

  /** Remember where the reader is. Called after every scroll and every programmatic move. */
  const remember = useCallback(() => {
    const el = rootRef.current;
    const at = el && readAnchor(el);
    if (at) anchor.current = at;
    return at;
  }, []);

  // Whenever pages change size (zoom, rotation, layout, a panel opening, a page being measured),
  // keep the reader on the same spot. The first run restores the position from the last visit.
  useLayoutEffect(() => {
    if (!root || !ready) return;
    applyAnchor(root, anchor.current);
  }, [root, ready, scale, rotation, layout, cover, sizes, box.w]);

  const scrollToPage = useCallback(
    (page: number) => {
      const container = rootRef.current;
      const el = container?.querySelector<HTMLElement>(`[data-page="${page}"]`);
      if (!el || !container) return;
      container.scrollTop = Math.max(0, el.offsetTop - PAD);
      remember();
    },
    [remember],
  );

  useEffect(() => {
    if (goTo) scrollToPage(goTo.page);
    // Only a new nonce should trigger a scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo?.nonce]);

  // Report the page the reader is on, and remember the spot.
  useEffect(() => {
    if (!root || !ready) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const at = remember();
      if (!at) return;
      const last = reported.current;
      if (at.page !== last.page || Math.abs(at.offset - last.offset) >= 0.02) {
        reported.current = at;
        onPageChange(at.page, at.offset);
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
  }, [root, ready, remember, onPageChange]);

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

  // A stylus hovers before it touches, so note it early. While one is near, the page stops
  // treating a drag as a scroll (see `data-pen` in viewer.css) and a drag selects text instead.
  // The same flag lets the ink tools ignore a resting palm.
  useEffect(() => {
    if (!root) return;
    const near = (e: PointerEvent) => {
      if (e.pointerType === "pen") root.dataset.pen = "near";
    };
    const gone = (e: PointerEvent) => {
      if (e.pointerType === "pen") delete root.dataset.pen;
    };
    root.addEventListener("pointerover", near);
    root.addEventListener("pointerdown", near);
    root.addEventListener("pointerleave", gone);
    root.addEventListener("pointercancel", gone);
    return () => {
      root.removeEventListener("pointerover", near);
      root.removeEventListener("pointerdown", near);
      root.removeEventListener("pointerleave", gone);
      root.removeEventListener("pointercancel", gone);
      delete root.dataset.pen;
    };
  }, [root]);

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
    let pinchFrame = 0;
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
      if (touches.size === 2 && startDistance > 0 && !pinchFrame) {
        // At most one zoom per frame, so a fast pinch doesn't queue up redraws.
        pinchFrame = requestAnimationFrame(() => {
          pinchFrame = 0;
          if (startDistance > 0) onZoomTo(startScale * (distance() / startDistance));
        });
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
      if (pinchFrame) cancelAnimationFrame(pinchFrame);
    };
  }, [root, onZoomTo]);

  const byPage = useMemo(() => {
    const map = new Map<number, Annotation[]>();
    for (const a of annotations) {
      const list = map.get(a.page);
      if (list) list.push(a);
      else map.set(a.page, [a]);
    }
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
    const pointerType = (e.nativeEvent as PointerEvent).pointerType;
    if (!pageEl) return onAnnotationClick(undefined, pointerType);
    const page = Number(pageEl.dataset.page);
    const size = sizes[page] ?? first;
    const rect = pageEl.getBoundingClientRect();
    const at = unrotatePoint(
      { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height },
      rotation,
    );
    const hit = [...(byPage.get(page) ?? [])]
      .reverse()
      .find((a) => hitTestAnnotation(a, at, 0.01, size.h / size.w));
    onAnnotationClick(hit?.id, pointerType);
  }

  return (
    <div
      ref={attach}
      className="gm-doc"
      data-layout={layout}
      data-cover={cover}
      data-tool={tool}
      tabIndex={0}
      role="region"
      aria-label="Document pages"
      aria-busy={!ready}
      onClick={onClick}
      style={{ ["--gm-gap" as string]: `${GAP}px`, ["--gm-pad" as string]: `${PAD}px` }}
    >
      {ready &&
        Array.from({ length: pdf.numPages }, (_, i) => i + 1).map((n) => (
          <PageView
            key={n}
            pdf={pdf}
            pageNumber={n}
            scale={scale}
            rotation={rotation}
            size={sizes[n] ?? first}
            annotations={byPage.get(n) ?? NONE}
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
