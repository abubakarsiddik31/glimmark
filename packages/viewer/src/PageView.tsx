import type { Annotation } from "@glimmark/core";
import { TextLayer } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import type { LoadedPdf } from "./pdf";

export interface PageViewProps {
  pdf: LoadedPdf;
  pageNumber: number;
  scale: number;
  /** Page size in PDF points at scale 1, used to reserve space before the page renders. */
  size: { w: number; h: number };
  annotations: Annotation[];
  activeId?: string;
  /** The scroll container, used to decide when this page is close enough to render. */
  root: HTMLElement | null;
  onMeasured(page: number, size: { w: number; h: number }): void;
}

const MAX_CANVAS_PIXELS = 16_000_000;

export function PageView({
  pdf,
  pageNumber,
  scale,
  size,
  annotations,
  activeId,
  root,
  onMeasured,
}: PageViewProps) {
  const wrapper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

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

        const viewport = page.getViewport({ scale });
        let ratio = window.devicePixelRatio || 1;
        const pixels = viewport.width * viewport.height * ratio * ratio;
        if (pixels > MAX_CANVAS_PIXELS) ratio *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);

        cv.width = Math.floor(viewport.width * ratio);
        cv.height = Math.floor(viewport.height * ratio);
        const render = page.render({
          canvas: cv,
          viewport: page.getViewport({ scale: scale * ratio }),
        });
        renderTask = render;

        tl.replaceChildren();
        textLayer = new TextLayer({
          textContentSource: page.streamTextContent(),
          container: tl,
          viewport,
        });
        await Promise.all([render.promise, textLayer.render()]);
      } catch (e) {
        if ((e as { name?: string }).name !== "RenderingCancelledException" && !cancelled) {
          console.error(`Page ${pageNumber} failed to render`, e);
        }
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
      // Free memory for pages that scrolled far away.
      cv.width = 0;
      cv.height = 0;
      tl.replaceChildren();
    };
  }, [near, pdf, pageNumber, scale, onMeasured]);

  const width = size.w * scale;
  const height = size.h * scale;

  return (
    <div
      ref={wrapper}
      className="gm-page"
      data-page={pageNumber}
      style={{ width, height, ["--total-scale-factor" as string]: scale }}
    >
      <canvas ref={canvas} style={{ width, height }} />
      <div ref={text} className="textLayer" />
      <div className="gm-hl-layer" aria-hidden="true">
        {annotations.map((a) =>
          a.rects.map((r, i) => (
            <span
              key={`${a.id}-${i}`}
              className="gm-hl"
              data-kind={a.kind}
              data-active={a.id === activeId}
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
                ["--hl" as string]: `var(--hl-${a.color})`,
              }}
            />
          )),
        )}
      </div>
    </div>
  );
}
