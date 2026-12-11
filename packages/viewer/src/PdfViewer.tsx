import { useEffect, useRef, useState } from "react";
import type { LoadedPdf } from "./pdf";

export interface PdfInfo {
  fingerprint: string;
  numPages: number;
}

export interface PdfViewerProps {
  pdf: LoadedPdf;
  /** 1-based page to show. */
  page: number;
  /** CSS pixels per PDF point. 1 = 72 dpi. */
  scale: number;
}

/**
 * Renders a single page to a canvas. The text layer, highlight overlay and continuous scroll
 * are added in milestones M1/M2 (see docs/02-roadmap.md).
 */
export function PdfViewer({ pdf, page, scale }: PdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    let task: { cancel(): void } | undefined;

    (async () => {
      try {
        const p = await pdf.doc.getPage(Math.min(Math.max(page, 1), pdf.numPages));
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const dpr = window.devicePixelRatio || 1;
        const viewport = p.getViewport({ scale: scale * dpr });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;
        const render = p.render({ canvas, viewport });
        task = render;
        await render.promise;
        setError(undefined);
      } catch (e) {
        if ((e as { name?: string }).name !== "RenderingCancelledException") setError(String(e));
      }
    })();

    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, page, scale]);

  return (
    <div className="gm-page">
      <canvas ref={canvasRef} />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
