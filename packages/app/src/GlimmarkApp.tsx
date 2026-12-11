import { useState } from "react";
import { loadPdf, PdfViewer, type LoadedPdf } from "@glimmark/viewer";
import type { PlatformAdapter } from "./platform";
import "./styles.css";

export function GlimmarkApp({ platform }: { platform: PlatformAdapter }) {
  const [pdf, setPdf] = useState<LoadedPdf>();
  const [name, setName] = useState("");
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [error, setError] = useState<string>();

  async function open() {
    try {
      const picked = await platform.pickPdf();
      if (!picked) return;
      const loaded = await loadPdf(picked.data);
      setPdf(loaded);
      setName(loaded.title ?? picked.name);
      setPage(1);
      setError(undefined);
    } catch (e) {
      setError(`Could not open that PDF: ${String(e)}`);
    }
  }

  return (
    <div className="gm-shell">
      <header className="gm-bar">
        <strong className="gm-brand">Glimmark</strong>
        {pdf && <span className="gm-title">{name}</span>}
        <span className="gm-spacer" />
        {pdf && (
          <>
            <button onClick={() => setScale((s) => Math.max(0.5, s - 0.25))} aria-label="Zoom out">
              −
            </button>
            <button onClick={() => setScale((s) => Math.min(4, s + 0.25))} aria-label="Zoom in">
              +
            </button>
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} aria-label="Previous page">
              ‹
            </button>
            <span className="gm-pageno">
              {page} / {pdf.numPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(pdf.numPages, p + 1))}
              disabled={page >= pdf.numPages}
              aria-label="Next page"
            >
              ›
            </button>
          </>
        )}
        <button className="gm-primary" onClick={open}>
          Open PDF
        </button>
      </header>

      <main className="gm-main">
        {error && <p role="alert">{error}</p>}
        {pdf ? (
          <PdfViewer pdf={pdf} page={page} scale={scale} />
        ) : (
          <div className="gm-empty">
            <h1>Read. Highlight. Everywhere.</h1>
            <p>Open a PDF to get started. Highlights will sync through your own Google Drive.</p>
            <button className="gm-primary" onClick={open}>
              Open PDF
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
