import type { Rotation } from "@glimmark/core";
import { useEffect, useRef, useState } from "react";
import type { LoadedPdf } from "./pdf";

interface Props {
  pdf: LoadedPdf;
  current: number;
  rotation: Rotation;
  onSelect(page: number): void;
}

const THUMB_WIDTH = 120;

/** A scrolling column of small page previews, drawn only when they come near the screen. */
export function Thumbnails({ pdf, current, rotation, onSelect }: Props) {
  const [list, setList] = useState<HTMLOListElement | null>(null);
  const pages = Array.from({ length: pdf.numPages }, (_, i) => i + 1);

  useEffect(() => {
    list
      ?.querySelector<HTMLElement>(`[data-thumb="${current}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [list, current]);

  return (
    <ol ref={setList} className="gm-thumbs" aria-label="Pages">
      {pages.map((n) => (
        <li key={n} data-thumb={n}>
          <button
            className="gm-thumb"
            aria-label={`Page ${n}`}
            aria-current={n === current ? "page" : undefined}
            onClick={() => onSelect(n)}
          >
            <Thumb pdf={pdf} page={n} rotation={rotation} root={list} />
            <span>{n}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Thumb({
  pdf,
  page,
  rotation,
  root,
}: {
  pdf: LoadedPdf;
  page: number;
  rotation: Rotation;
  root: HTMLElement | null;
}) {
  const holder = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [ratio, setRatio] = useState(1.3);

  useEffect(() => {
    const el = holder.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(([entry]) => setNear(!!entry?.isIntersecting), {
      root,
      rootMargin: "300px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    const cv = canvas.current;
    if (!near || !cv) return;
    let cancelled = false;
    let task: { cancel(): void; promise: Promise<unknown> } | undefined;
    void (async () => {
      try {
        const p = await pdf.doc.getPage(page);
        if (cancelled) return;
        const turn = (p.rotate + rotation) % 360;
        const base = p.getViewport({ scale: 1, rotation: turn });
        const dpr = window.devicePixelRatio || 1;
        const viewport = p.getViewport({ scale: (THUMB_WIDTH * dpr) / base.width, rotation: turn });
        cv.width = Math.floor(viewport.width);
        cv.height = Math.floor(viewport.height);
        setRatio(base.height / base.width);
        task = p.render({ canvas: cv, viewport });
        await task.promise;
      } catch {
        /* a cancelled render is expected when scrolling quickly */
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
      cv.width = 0;
      cv.height = 0;
    };
  }, [near, pdf, page, rotation]);

  return (
    <span
      ref={holder}
      className="gm-thumb-page"
      style={{ width: THUMB_WIDTH, height: THUMB_WIDTH * ratio }}
    >
      <canvas ref={canvas} style={{ width: THUMB_WIDTH, height: THUMB_WIDTH * ratio }} />
    </span>
  );
}
