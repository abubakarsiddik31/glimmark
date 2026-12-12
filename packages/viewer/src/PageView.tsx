import {
  colorToCss,
  rotatePoint,
  rotateRect,
  simplifyPath,
  unrotatePoint,
  type Annotation,
  type Point,
  type Rotation,
} from "@glimmark/core";
import { TextLayer } from "pdfjs-dist";
import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { clearMarks, markPage } from "./findMarks";
import { OcrTextLayer } from "./ocr/OcrTextLayer";
import type { LoadedPdf } from "./pdf";
import { TextBox } from "./TextBox";
import type { FindOptions, Pen, Tool, ToolHandlers } from "./types";

export interface PageViewProps {
  pdf: LoadedPdf;
  pageNumber: number;
  scale: number;
  rotation: Rotation;
  /** Page size in PDF points at scale 1 and rotation 0, used to reserve space before rendering. */
  size: { w: number; h: number };
  annotations: Annotation[];
  activeId?: string;
  editingId?: string;
  tool: Tool;
  pen: Pen;
  handlers: ToolHandlers;
  find?: FindOptions;
  /** Which match on this page is the current one, if any. */
  activeNth?: number;
  /** The scroll container, used to decide when this page is close enough to render. */
  root: HTMLElement | null;
  onMeasured(page: number, size: { w: number; h: number }): void;
  onFindActive(range: Range): void;
}

const MAX_CANVAS_PIXELS = 16_000_000;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export const PageView = memo(function PageView({
  pdf,
  pageNumber,
  scale,
  rotation,
  size,
  annotations,
  activeId,
  editingId,
  tool,
  pen,
  handlers,
  find,
  activeNth,
  root,
  onMeasured,
  onFindActive,
}: PageViewProps) {
  const wrapper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const ocrLayer = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [textReady, setTextReady] = useState(false);
  const [live, setLive] = useState<Point[]>();

  // Text recognized from a scanned page replaces the (empty) PDF.js text layer.
  const ocrWords = useSyncExternalStore(
    useCallback(
      (notify: () => void) => pdf.ocr.subscribePage(pageNumber, notify),
      [pdf, pageNumber],
    ),
    () => pdf.ocr.get(pageNumber),
  );

  useEffect(() => {
    const el = wrapper.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(([entry]) => setNear(!!entry?.isIntersecting), {
      root,
      rootMargin: "150% 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    const cv = canvas.current;
    const tl = text.current;
    if (!near || !cv || !tl) return;

    let cancelled = false;
    let renderTask: { cancel(): void; promise: Promise<unknown> } | undefined;
    let textLayer: TextLayer | undefined;

    (async () => {
      try {
        const page = await pdf.doc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        onMeasured(pageNumber, { w: base.width, h: base.height });

        const turn = (page.rotate + rotation) % 360;
        const viewport = page.getViewport({ scale, rotation: turn });
        let ratio = window.devicePixelRatio || 1;
        const pixels = viewport.width * viewport.height * ratio * ratio;
        if (pixels > MAX_CANVAS_PIXELS) ratio *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);

        cv.width = Math.floor(viewport.width * ratio);
        cv.height = Math.floor(viewport.height * ratio);
        const render = page.render({
          canvas: cv,
          viewport: page.getViewport({ scale: scale * ratio, rotation: turn }),
        });
        renderTask = render;

        tl.replaceChildren();
        if (pdf.ocr.has(pageNumber)) {
          await render.promise;
        } else {
          textLayer = new TextLayer({
            textContentSource: page.streamTextContent(),
            container: tl,
            viewport,
          });
          await Promise.all([render.promise, textLayer.render()]);
        }
        if (!cancelled) setTextReady(true);
      } catch (e) {
        if ((e as { name?: string }).name !== "RenderingCancelledException" && !cancelled) {
          console.error(`Page ${pageNumber} failed to render`, e);
        }
      }
    })();

    return () => {
      cancelled = true;
      setTextReady(false);
      renderTask?.cancel();
      textLayer?.cancel();
      clearMarks(pageNumber);
      // Free memory for pages that scrolled far away.
      cv.width = 0;
      cv.height = 0;
      tl.replaceChildren();
    };
  }, [near, pdf, pageNumber, scale, rotation, onMeasured]);

  // Mark search matches once the text is on screen.
  useEffect(() => {
    const tl = ocrWords ? ocrLayer.current : text.current;
    if (!textReady || !tl) return;
    const active = markPage(tl, pageNumber, find, activeNth);
    if (active) onFindActive(active);
    return () => clearMarks(pageNumber);
  }, [textReady, ocrWords, find, activeNth, pageNumber, onFindActive]);

  const quarter = rotation % 180 !== 0;
  const baseW = size.w * scale;
  const baseH = size.h * scale;
  const width = quarter ? baseH : baseW;
  const height = quarter ? baseW : baseH;

  const toDisplayed = (e: { clientX: number; clientY: number }): Point => {
    const box = wrapper.current!.getBoundingClientRect();
    return {
      x: clamp01((e.clientX - box.left) / box.width),
      y: clamp01((e.clientY - box.top) / box.height),
    };
  };
  const toPage = (e: { clientX: number; clientY: number }): Point =>
    unrotatePoint(toDisplayed(e), rotation);

  function onToolDown(e: React.PointerEvent) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (tool === "draw") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setLive([toDisplayed(e)]);
    } else if (tool === "erase") {
      e.currentTarget.setPointerCapture(e.pointerId);
      handlers.onErase(pageNumber, toPage(e));
    }
  }

  function onToolMove(e: React.PointerEvent) {
    if (tool === "draw" && live) {
      const next = toDisplayed(e);
      const last = live[live.length - 1]!;
      if (Math.hypot(next.x - last.x, (next.y - last.y) * (height / width)) > 0.0015) {
        setLive([...live, next]);
      }
    } else if (tool === "erase" && e.buttons === 1) {
      handlers.onErase(pageNumber, toPage(e));
    }
  }

  function onToolUp() {
    if (tool !== "draw" || !live) return;
    const stroke = live.map((p) => unrotatePoint(p, rotation));
    const points = simplifyPath(stroke, 0.0012, size.h / size.w);
    handlers.onDraw(pageNumber, points.length === 1 ? [points[0]!, points[0]!] : points);
    setLive(undefined);
  }

  const marks = annotations.filter(
    (a) => a.kind === "highlight" || a.kind === "underline" || a.kind === "strike",
  );
  const inks = annotations.filter((a) => a.kind === "ink");
  const texts = annotations.filter((a) => a.kind === "text");
  const toolActive = tool === "draw" || tool === "text" || tool === "erase";
  const px = (p: Point) => {
    const d = rotatePoint(p, rotation);
    return `${(d.x * width).toFixed(1)},${(d.y * height).toFixed(1)}`;
  };

  return (
    <div
      ref={wrapper}
      className="gm-page"
      data-page={pageNumber}
      style={{ width, height, ["--total-scale-factor" as string]: scale }}
    >
      <canvas ref={canvas} style={{ width, height }} />

      <div className="gm-hl-layer" aria-hidden="true">
        {marks.map((a) =>
          a.rects.map((r, i) => {
            const d = rotateRect(r, rotation);
            return (
              <span
                key={`${a.id}-${i}`}
                className="gm-hl"
                data-kind={a.kind}
                data-active={a.id === activeId}
                style={{
                  left: `${d.x * 100}%`,
                  top: `${d.y * 100}%`,
                  width: `${d.w * 100}%`,
                  height: `${d.h * 100}%`,
                  ["--hl" as string]: colorToCss(a.color),
                }}
              />
            );
          }),
        )}
      </div>

      <svg className="gm-ink-layer" width={width} height={height} aria-hidden="true">
        {inks.map((a) => (
          <g key={a.id} data-active={a.id === activeId}>
            {(a.paths ?? []).map((path, i) => (
              <polyline
                key={i}
                points={path.map(px).join(" ")}
                fill="none"
                stroke={colorToCss(a.color)}
                strokeWidth={Math.max(1, (a.strokeWidth ?? 0.004) * baseW)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </g>
        ))}
        {live && (
          <polyline
            points={live
              .map((p) => `${(p.x * width).toFixed(1)},${(p.y * height).toFixed(1)}`)
              .join(" ")}
            fill="none"
            stroke={colorToCss(pen.color)}
            strokeWidth={Math.max(1, pen.width * baseW)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      <div ref={text} className="textLayer" />
      {ocrWords && (
        <OcrTextLayer
          ref={ocrLayer}
          words={ocrWords}
          width={baseW}
          height={baseH}
          rotation={rotation}
        />
      )}

      {texts.map((a) => (
        <TextBox
          key={a.id}
          annotation={a}
          rotation={rotation}
          baseW={baseW}
          baseH={baseH}
          active={a.id === activeId}
          editing={a.id === editingId}
          movable={tool === "text" || tool === "select"}
          clickable={tool !== "draw" && tool !== "erase"}
          handlers={handlers}
        />
      ))}

      {toolActive && (
        <div
          className="gm-tool-layer"
          data-tool={tool}
          onPointerDown={onToolDown}
          onPointerMove={onToolMove}
          onPointerUp={onToolUp}
          onPointerCancel={() => setLive(undefined)}
          // Text is placed on click, after the browser has finished moving focus,
          // so the new text box can keep it.
          onClick={(e) => tool === "text" && handlers.onPlaceText(pageNumber, toPage(e))}
        />
      )}
    </div>
  );
});
