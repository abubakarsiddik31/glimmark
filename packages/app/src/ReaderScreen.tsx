import { ArrowLeft, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PdfViewer } from "@glimmark/viewer";
import type { LibraryItem } from "./LibraryScreen";

interface Props {
  item: LibraryItem;
  folderName?: string;
  onBack(): void;
  onPage(page: number): void;
}

export function ReaderScreen({ item, folderName, onBack, onPage }: Props) {
  const { pdf, page } = item;
  const [scale, setScale] = useState(1.25);
  const [chrome, setChrome] = useState(true);
  const stage = useRef<HTMLDivElement>(null);

  const go = useCallback((p: number) => onPage(Math.min(Math.max(p, 1), pdf.numPages)), [onPage, pdf.numPages]);
  const zoom = useCallback((d: number) => setScale((s) => Math.min(4, Math.max(0.5, +(s + d).toFixed(2)))), []);

  useEffect(() => {
    stage.current?.focus();
  }, []);

  useEffect(() => {
    // Reading comes first: hide the bars a moment after the page opens.
    const t = setTimeout(() => setChrome(false), 2500);
    return () => clearTimeout(t);
  }, []);

  function onKey(e: React.KeyboardEvent) {
    if (e.target instanceof HTMLInputElement) return;
    switch (e.key) {
      case "ArrowRight":
      case "PageDown":
        go(page + 1);
        break;
      case "ArrowLeft":
      case "PageUp":
        go(page - 1);
        break;
      case "+":
      case "=":
        zoom(0.25);
        break;
      case "-":
        zoom(-0.25);
        break;
      case "Escape":
        onBack();
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  return (
    <div className="gm-reader" onKeyDown={onKey}>
      <div className="gm-bar gm-bar-top" data-hidden={!chrome}>
        <button className="gm-ghost" onClick={onBack} aria-label="Back to library">
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <span className="gm-doc-title">{item.name}</span>
        <button className="gm-ghost" onClick={() => zoom(-0.25)} aria-label="Zoom out">
          <Minus size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button className="gm-ghost" onClick={() => zoom(0.25)} aria-label="Zoom in">
          <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div
        ref={stage}
        className="gm-stage"
        tabIndex={0}
        aria-label="Document"
        onClick={() => setChrome((c) => !c)}
      >
        <PdfViewer pdf={pdf} page={page} scale={scale} />
      </div>

      <div className="gm-bar gm-bar-bottom" data-hidden={!chrome}>
        <label className="gm-sr" htmlFor="gm-page">
          Page
        </label>
        <input
          id="gm-page"
          className="gm-slider"
          type="range"
          min={1}
          max={pdf.numPages}
          value={page}
          onChange={(e) => go(Number(e.target.value))}
        />
        <span className="gm-pageno" aria-live="polite">
          {page} / {pdf.numPages}
        </span>
        <span className="gm-chip">{folderName ? `Folder: ${folderName}` : "Folder not connected"}</span>
      </div>
    </div>
  );
}
