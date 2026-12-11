import {
  activeAnnotations,
  addAnnotation,
  removeAnnotation,
  restoreAnnotation,
  setReadingPosition,
  updateAnnotation,
  type Annotation,
  type HighlightColor,
} from "@glimmark/core";
import { DocumentView, fitWidthScale, type LoadedPdf, type SelectionInfo } from "@glimmark/viewer";
import { ArrowLeft, Highlighter, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HighlightsPanel } from "./HighlightsPanel";
import { SelectionToolbar } from "./SelectionToolbar";
import type { Storage, LibraryEntry } from "./storage";
import type { SyncManager } from "./sync/SyncManager";
import { describeStatus, useSyncStatus } from "./sync/useSyncStatus";
import { useGlimmarkDoc } from "./useGlimmarkDoc";

interface Props {
  storage: Storage;
  manager: SyncManager;
  deviceId: string;
  entry: LibraryEntry;
  pdf: LoadedPdf;
  folderName?: string;
  onBack(): void;
  onPage(page: number): void;
}

const COLOR_KEYS: Record<string, HighlightColor> = {
  "1": "yellow",
  "2": "green",
  "3": "blue",
  "4": "pink",
  "5": "orange",
};

export function ReaderScreen({
  storage,
  manager,
  deviceId,
  entry,
  pdf,
  folderName,
  onBack,
  onPage,
}: Props) {
  const { doc, update, adopt, flush } = useGlimmarkDoc(storage, pdf.fingerprint, entry.name);
  const status = useSyncStatus(manager);
  const docReady = !!doc;
  const fingerprint = pdf.fingerprint;

  // Highlights that arrive from another device while this one is open.
  useEffect(
    () =>
      manager.onDocUpdated((incoming) => {
        if (incoming.fingerprint === fingerprint) adopt(incoming);
      }),
    [manager, adopt, fingerprint],
  );

  // Sync when the document opens, and a few seconds after the last change.
  useEffect(() => {
    if (docReady) void manager.syncDoc(fingerprint);
  }, [docReady, manager, fingerprint]);
  useEffect(() => {
    if (!doc) return;
    const timer = setTimeout(() => {
      flush();
      void manager.syncDoc(fingerprint);
    }, 3000);
    return () => clearTimeout(timer);
  }, [doc, flush, manager, fingerprint]);
  const [scale, setScale] = useState<number>();
  const [page, setPage] = useState(entry.page);
  const [goTo, setGoTo] = useState<{ page: number; nonce: number }>();
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState(false);
  const [selection, setSelection] = useState<SelectionInfo | null>(null);
  const [activeId, setActiveId] = useState<string>();
  const [toast, setToast] = useState<{ text: string; undo?: () => void }>();
  const shell = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const annotations = useMemo(() => (doc ? activeAnnotations(doc) : []), [doc]);

  useEffect(() => {
    if (shell.current) void fitWidthScale(pdf, shell.current.clientWidth).then(setScale);
  }, [pdf]);

  // Reading comes first: hide the bars a moment after the page opens.
  useEffect(() => {
    const t = setTimeout(() => setChrome(false), 2500);
    return () => clearTimeout(t);
  }, []);

  const showToast = useCallback((text: string, undo?: () => void) => {
    clearTimeout(toastTimer.current);
    setToast({ text, undo });
    toastTimer.current = setTimeout(() => setToast(undefined), 6000);
  }, []);

  const handlePage = useCallback(
    (p: number) => {
      setPage(p);
      onPage(p);
      update((d) => setReadingPosition(d, { page: p, offset: 0 }, deviceId, Date.now()));
    },
    [onPage, update, deviceId],
  );

  const go = useCallback(
    (p: number) => {
      const target = Math.min(Math.max(p, 1), pdf.numPages);
      setPage(target);
      setGoTo((g) => ({ page: target, nonce: (g?.nonce ?? 0) + 1 }));
    },
    [pdf.numPages],
  );

  const zoom = useCallback(
    (d: number) => setScale((s) => Math.min(4, Math.max(0.5, +((s ?? 1) + d).toFixed(2)))),
    [],
  );

  const highlight = useCallback(
    (color: HighlightColor) => {
      if (!selection) return;
      const id = crypto.randomUUID();
      update((d) =>
        addAnnotation(
          d,
          { id, page: selection.page, rects: selection.rects, quote: selection.quote, color },
          deviceId,
          Date.now(),
        ),
      );
      document.getSelection()?.removeAllRanges();
      setSelection(null);
      setActiveId(id);
      showToast("Highlight saved", () =>
        update((d) => removeAnnotation(d, id, deviceId, Date.now())),
      );
    },
    [selection, update, deviceId, showToast],
  );

  const remove = useCallback(
    (id: string) => {
      update((d) => removeAnnotation(d, id, deviceId, Date.now()));
      setActiveId(undefined);
      showToast("Highlight deleted", () =>
        update((d) => restoreAnnotation(d, id, deviceId, Date.now())),
      );
    },
    [update, deviceId, showToast],
  );

  const copyQuote = useCallback(() => {
    if (selection) void navigator.clipboard?.writeText(selection.quote);
    setSelection(null);
  }, [selection]);

  function onKeyDown(e: React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    const color = COLOR_KEYS[e.key];
    if (color && selection) {
      highlight(color);
    } else if (e.key === "ArrowRight" || e.key === "PageDown") {
      go(page + 1);
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      go(page - 1);
    } else if (e.key === "+" || e.key === "=") {
      zoom(0.25);
    } else if (e.key === "-") {
      zoom(-0.25);
    } else if (e.key === "Escape") {
      if (selection || activeId) {
        document.getSelection()?.removeAllRanges();
        setActiveId(undefined);
      } else onBack();
    } else return;
    e.preventDefault();
  }

  function onHighlightClick(id: string | undefined) {
    if (id) {
      setActiveId(id);
      setPanel(true);
    } else {
      setActiveId(undefined);
      setChrome((c) => !c);
    }
  }

  function selectFromPanel(a: Annotation) {
    setActiveId(a.id);
    go(a.page);
  }

  return (
    <div className="gm-reader" ref={shell} onKeyDown={onKeyDown} data-panel={panel}>
      <div className="gm-bar gm-bar-top" data-hidden={!chrome}>
        <button className="gm-ghost" onClick={onBack} aria-label="Back to library">
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <span className="gm-doc-title">{entry.name}</span>
        <button className="gm-ghost" onClick={() => zoom(-0.25)} aria-label="Zoom out">
          <Minus size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button className="gm-ghost" onClick={() => zoom(0.25)} aria-label="Zoom in">
          <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          className="gm-ghost"
          onClick={() => setPanel((p) => !p)}
          aria-label={`Highlights (${annotations.length})`}
          aria-pressed={panel}
        >
          <Highlighter size={20} strokeWidth={1.75} aria-hidden="true" />
          {annotations.length > 0 && <span className="gm-count">{annotations.length}</span>}
        </button>
      </div>

      <div className="gm-reader-body">
        {scale && doc ? (
          <DocumentView
            pdf={pdf}
            scale={scale}
            annotations={annotations}
            activeId={activeId}
            initialPage={entry.page}
            goTo={goTo}
            onPageChange={handlePage}
            onSelection={setSelection}
            onHighlightClick={onHighlightClick}
          />
        ) : (
          <div className="gm-doc" aria-busy="true" />
        )}

        {panel && (
          <HighlightsPanel
            annotations={annotations}
            activeId={activeId}
            onSelect={selectFromPanel}
            onNote={(id, note) =>
              update((d) =>
                updateAnnotation(d, id, { note: note || undefined }, deviceId, Date.now()),
              )
            }
            onColor={(id, color) =>
              update((d) => updateAnnotation(d, id, { color }, deviceId, Date.now()))
            }
            onDelete={remove}
            onClose={() => setPanel(false)}
          />
        )}
      </div>

      {selection && (
        <SelectionToolbar selection={selection} onColor={highlight} onCopy={copyQuote} />
      )}

      {toast && (
        <div className="gm-toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              className="gm-ghost"
              onClick={() => {
                toast.undo?.();
                setToast(undefined);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}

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
        <span
          className="gm-chip"
          data-tone={
            status.kind === "error" || status.kind === "needs-permission"
              ? "warn"
              : status.kind === "idle" && status.lastSynced
                ? "ok"
                : undefined
          }
        >
          {describeStatus(status, folderName)}
        </span>
      </div>
    </div>
  );
}
