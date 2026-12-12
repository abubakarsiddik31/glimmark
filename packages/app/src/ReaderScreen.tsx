import {
  activeAnnotations,
  addAnnotation,
  boundsOf,
  exportAnnotatedPdf,
  highlightsToMarkdown,
  hitTestAnnotation,
  normalizeRotation,
  removeAnnotation,
  restoreAnnotation,
  setReadingPosition,
  stepZoom,
  updateAnnotation,
  type Annotation,
  type AnnotationKind,
  type HighlightColor,
  type Rotation,
} from "@glimmark/core";
import {
  DocumentView,
  findInPdf,
  firstPageSize,
  getOutline,
  type FindOptions,
  type Layout,
  type LoadedPdf,
  type OutlineNode,
  type PageMatchCount,
  type Pen,
  type SelectionInfo,
  type Tool,
  type ToolHandlers,
  type ZoomSetting,
} from "@glimmark/viewer";
import { Minimize2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ContentsPanel, type SideTab } from "./ContentsPanel";
import { downloadBytes, downloadText, printPdf, saveAs } from "./exporting";
import { FindBar } from "./FindBar";
import { HighlightsPanel } from "./HighlightsPanel";
import { ReaderToolbar } from "./ReaderToolbar";
import { ScanBanner } from "./ScanBanner";
import { SelectionToolbar } from "./SelectionToolbar";
import type { LibraryEntry, Storage } from "./storage";
import type { SyncManager } from "./sync/SyncManager";
import { describeStatus, useSyncStatus } from "./sync/useSyncStatus";
import { ToolOptions, type TextStyle } from "./ToolOptions";
import { useGlimmarkDoc } from "./useGlimmarkDoc";
import { useOcr, type OcrEngineFactory } from "./useOcr";
import { usePref } from "./usePref";
import { useReadAloud } from "./useReadAloud";

interface Props {
  storage: Storage;
  manager: SyncManager;
  deviceId: string;
  entry: LibraryEntry;
  pdf: LoadedPdf;
  folderName?: string;
  /** Host-provided text recognition; the shared browser engine is used when absent. */
  createOcrEngine?: OcrEngineFactory;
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

const clampScale = (s: number) => Math.min(5, Math.max(0.25, Math.round(s * 100) / 100));

export function ReaderScreen({
  storage,
  manager,
  deviceId,
  entry,
  pdf,
  folderName,
  createOcrEngine,
  onBack,
  onPage,
}: Props) {
  const { doc, update, adopt, flush } = useGlimmarkDoc(storage, pdf.fingerprint, entry.name);
  const status = useSyncStatus(manager);
  const docReady = !!doc;
  const fingerprint = pdf.fingerprint;

  // --- Sync with other devices ---------------------------------------------------------------
  useEffect(
    () =>
      manager.onDocUpdated((incoming) => {
        if (incoming.fingerprint === fingerprint) adopt(incoming);
      }),
    [manager, adopt, fingerprint],
  );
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

  // --- View state ----------------------------------------------------------------------------
  const [zoom, setZoom] = usePref<ZoomSetting>("zoom", { mode: "fit-width" });
  const [layout, setLayout] = usePref<Layout>("layout", "single");
  const [cover, setCover] = usePref("cover", false);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState<Rotation>(0);
  const [page, setPage] = useState(entry.page);
  const pageRef = useRef(page);
  const [goTo, setGoTo] = useState<{ page: number; nonce: number }>();
  const [focusMode, setFocusMode] = useState(false);
  const [aspect, setAspect] = useState(1.3);

  // --- Tools ---------------------------------------------------------------------------------
  const [tool, setTool] = useState<Tool>("select");
  const [highlightColor, setHighlightColor] = usePref<HighlightColor>("highlightColor", "yellow");
  const [pen, setPen] = usePref<Pen>("pen", { color: "#d92d20", width: 0.005 });
  const [textStyle, setTextStyle] = usePref<TextStyle>("text", { color: "#1c1917", size: 0.02 });
  const [selection, setSelection] = useState<SelectionInfo | null>(null);
  const selectionRef = useRef<SelectionInfo | null>(null);
  const [activeId, setActiveId] = useState<string>();
  const [editingId, setEditingId] = useState<string>();

  // --- Panels --------------------------------------------------------------------------------
  const [side, setSide] = useState<SideTab | null>(null);
  const [panel, setPanel] = useState(false);
  const [outline, setOutline] = useState<OutlineNode[]>();
  const [toast, setToast] = useState<{ text: string; undo?: () => void }>();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // --- Find ----------------------------------------------------------------------------------
  const [findOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [result, setResult] = useState<{
    query: string;
    matchCase: boolean;
    counts: PageMatchCount[];
  }>();
  const [matchIndex, setMatchIndex] = useState(0);
  const [findFocus, setFindFocus] = useState(0);

  const annotations = useMemo(() => (doc ? activeAnnotations(doc) : []), [doc]);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    let live = true;
    void firstPageSize(pdf).then((s) => live && setAspect(s.h / s.w));
    return () => {
      live = false;
    };
  }, [pdf]);

  useEffect(() => {
    if (side !== "contents" || outline !== undefined) return;
    let live = true;
    void getOutline(pdf).then((o) => live && setOutline(o));
    return () => {
      live = false;
    };
  }, [side, outline, pdf]);

  const showToast = useCallback((text: string, undo?: () => void) => {
    clearTimeout(toastTimer.current);
    setToast({ text, undo });
    toastTimer.current = setTimeout(() => setToast(undefined), 6000);
  }, []);

  // --- Navigation ----------------------------------------------------------------------------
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

  const readAloud = useReadAloud(pdf, go);

  // --- Scanned pages -------------------------------------------------------------------------
  const ocr = useOcr({
    pdf,
    storage,
    currentPage: () => pageRef.current,
    createEngine: createOcrEngine,
  });
  // Recognized text changes what find can see, so searches are redone when it does.
  const ocrRevision = useSyncExternalStore(pdf.ocr.subscribe, () => pdf.ocr.revision);

  const onZoomTo = useCallback(
    (s: number) => setZoom({ mode: "custom", scale: clampScale(s) }),
    [setZoom],
  );
  const zoomBy = (direction: 1 | -1) => onZoomTo(stepZoom(scale, direction));
  const rotate = (direction: 1 | -1) => setRotation((r) => normalizeRotation(r + direction * 90));

  // --- Find ----------------------------------------------------------------------------------
  const lastSearch = useRef("");
  useEffect(() => {
    if (!findOpen || !query) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      void findInPdf(pdf, query, matchCase, abort.signal).then((counts) => {
        if (abort.signal.aborted) return;
        setResult({ query, matchCase, counts });
        // Newly recognized pages only refresh the counts; a new search starts from the first match.
        const key = `${matchCase}:${query}`;
        if (lastSearch.current === key) return;
        lastSearch.current = key;
        setMatchIndex(0);
        const first = counts[0];
        if (first && first.page !== pageRef.current) go(first.page);
      });
    }, 200);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [findOpen, query, matchCase, pdf, go, ocrRevision]);

  const counts =
    result && result.query === query && result.matchCase === matchCase ? result.counts : [];
  const searching =
    findOpen &&
    query !== "" &&
    counts.length === 0 &&
    !(result && result.query === query && result.matchCase === matchCase);
  const total = counts.reduce((n, c) => n + c.count, 0);

  const locate = (index: number) => {
    let rest = index;
    for (const c of counts) {
      if (rest < c.count) return { page: c.page, nth: rest };
      rest -= c.count;
    }
    return undefined;
  };
  const activeMatch = total > 0 ? locate(matchIndex % total) : undefined;

  const find = useMemo<FindOptions | undefined>(
    () => (findOpen && query ? { query, matchCase, active: activeMatch } : undefined),
    // `activeMatch` is rebuilt every render; compare by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [findOpen, query, matchCase, activeMatch?.page, activeMatch?.nth],
  );

  const moveMatch = (step: 1 | -1) => {
    if (total === 0) return;
    const next = (((matchIndex + step) % total) + total) % total;
    setMatchIndex(next);
    const m = locate(next);
    if (m && m.page !== pageRef.current) go(m.page);
  };

  const openFind = () => {
    setFindOpen(true);
    setFindFocus((n) => n + 1);
  };

  // --- Annotations ---------------------------------------------------------------------------
  const mark = useCallback(
    (kind: AnnotationKind, color: HighlightColor, info: SelectionInfo | null) => {
      if (!info) return;
      const id = crypto.randomUUID();
      update((d) =>
        addAnnotation(
          d,
          { id, kind, page: info.page, rects: info.rects, quote: info.quote, color },
          deviceId,
          Date.now(),
        ),
      );
      document.getSelection()?.removeAllRanges();
      setSelection(null);
      setActiveId(id);
      showToast(kind === "highlight" ? "Highlight saved" : "Mark saved", () =>
        update((d) => removeAnnotation(d, id, deviceId, Date.now())),
      );
    },
    [update, deviceId, showToast],
  );

  const remove = useCallback(
    (id: string) => {
      update((d) => removeAnnotation(d, id, deviceId, Date.now()));
      setActiveId(undefined);
      showToast("Deleted", () => update((d) => restoreAnnotation(d, id, deviceId, Date.now())));
    },
    [update, deviceId, showToast],
  );

  const impl: ToolHandlers = {
    onDraw(p, points) {
      update((d) =>
        addAnnotation(
          d,
          {
            id: crypto.randomUUID(),
            kind: "ink",
            page: p,
            rects: [boundsOf(points, pen.width)],
            quote: "",
            color: pen.color,
            paths: [points],
            strokeWidth: pen.width,
          },
          deviceId,
          Date.now(),
        ),
      );
    },
    onPlaceText(p, at) {
      const w = 0.3;
      const h = textStyle.size * 1.4;
      const id = crypto.randomUUID();
      update((d) =>
        addAnnotation(
          d,
          {
            id,
            kind: "text",
            page: p,
            rects: [{ x: Math.min(at.x, 1 - w), y: Math.min(at.y, 1 - h), w, h }],
            quote: "",
            text: "",
            color: textStyle.color,
            fontSize: textStyle.size,
          },
          deviceId,
          Date.now(),
        ),
      );
      setEditingId(id);
      setActiveId(id);
    },
    onErase(p, at) {
      const hits = annotations.filter(
        (a) => a.page === p && hitTestAnnotation(a, at, 0.012, aspect),
      );
      if (hits.length === 0) return;
      update((d) => hits.reduce((acc, a) => removeAnnotation(acc, a.id, deviceId, Date.now()), d));
    },
    onTextCommit(id, text, size) {
      setEditingId(undefined);
      const current = doc?.annotations[id];
      if (!current) return;
      if (!text.trim()) {
        update((d) => removeAnnotation(d, id, deviceId, Date.now()));
        return;
      }
      const rect = current.rects[0];
      update((d) =>
        updateAnnotation(
          d,
          id,
          { text, quote: text, rects: rect ? [{ ...rect, h: size.h }] : current.rects },
          deviceId,
          Date.now(),
        ),
      );
    },
    onTextMove(id, topLeft) {
      const rect = doc?.annotations[id]?.rects[0];
      if (!rect) return;
      update((d) =>
        updateAnnotation(
          d,
          id,
          { rects: [{ ...rect, x: topLeft.x, y: topLeft.y }] },
          deviceId,
          Date.now(),
        ),
      );
    },
    onEditText(id) {
      setEditingId(id);
      setActiveId(id);
    },
  };
  // The viewer gets one stable object that always calls the latest handlers, so page views
  // are not redrawn just because this component re-rendered.
  const implRef = useRef(impl);
  useEffect(() => {
    implRef.current = impl;
  });
  const handlers = useMemo<ToolHandlers>(
    () => ({
      onDraw: (...a) => implRef.current.onDraw(...a),
      onPlaceText: (...a) => implRef.current.onPlaceText(...a),
      onErase: (...a) => implRef.current.onErase(...a),
      onTextCommit: (...a) => implRef.current.onTextCommit(...a),
      onTextMove: (...a) => implRef.current.onTextMove(...a),
      onEditText: (...a) => implRef.current.onEditText(...a),
    }),
    [],
  );

  const handleSelection = useCallback((info: SelectionInfo | null) => {
    selectionRef.current = info;
    setSelection(info);
  }, []);

  // The highlight tool marks the selection as soon as the pointer is released.
  useEffect(() => {
    if (tool !== "highlight") return;
    const onUp = () => {
      setTimeout(() => {
        if (selectionRef.current) mark("highlight", highlightColor, selectionRef.current);
      }, 160);
    };
    document.addEventListener("pointerup", onUp);
    return () => document.removeEventListener("pointerup", onUp);
  }, [tool, highlightColor, mark]);

  const copySelection = () => {
    if (selection) void navigator.clipboard?.writeText(selection.quote);
    setSelection(null);
  };

  const chooseTool = (next: Tool) => {
    setTool(next);
    setEditingId(undefined);
    document.getSelection()?.removeAllRanges();
  };

  // --- Save, print, focus ---------------------------------------------------------------------
  const annotatedBytes = async () => {
    const original = await storage.getPdf(entry.id);
    if (!original || !doc) throw new Error("PDF not available");
    return exportAnnotatedPdf(original, activeAnnotations(doc));
  };

  const attempt = (label: string, task: () => Promise<void>) => {
    task().catch(() => showToast(`Couldn't ${label}. Try again.`));
  };

  function save() {
    attempt("save the PDF", async () => {
      if (await saveAs(await annotatedBytes(), entry.name)) showToast("Saved");
    });
  }
  function print() {
    attempt("print the PDF", async () => printPdf(await annotatedBytes()));
  }
  function downloadOriginal() {
    attempt("download the PDF", async () => {
      const original = await storage.getPdf(entry.id);
      if (original) downloadBytes(original, `${entry.name}.pdf`);
    });
  }
  const downloadHighlights = () => {
    if (doc)
      downloadText(highlightsToMarkdown({ ...doc, title: entry.name }), `${entry.name} highlights`);
  };

  const toggleFocus = () => {
    if (!focusMode) {
      setFocusMode(true);
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    } else {
      setFocusMode(false);
      if (document.fullscreenElement) void document.exitFullscreen();
    }
  };
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFocusMode(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleSide = () => {
    setSide((s) => (s ? null : "contents"));
    if (window.innerWidth < 960) setPanel(false);
  };
  const togglePanel = () => {
    setPanel((p) => !p);
    if (window.innerWidth < 960) setSide(null);
  };

  // --- Keyboard ------------------------------------------------------------------------------
  function onKeyDown(e: React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    const inField =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;

    if (e.ctrlKey || e.metaKey) {
      switch (e.key.toLowerCase()) {
        case "f":
          openFind();
          break;
        case "p":
          print();
          break;
        case "s":
          save();
          break;
        case "=":
        case "+":
          zoomBy(1);
          break;
        case "-":
          zoomBy(-1);
          break;
        case "0":
          onZoomTo(1);
          break;
        case "[":
          rotate(-1);
          break;
        case "]":
          rotate(1);
          break;
        case "g":
          document.getElementById("gm-page-input")?.focus();
          break;
        default:
          return;
      }
      e.preventDefault();
      return;
    }
    if (inField) return;

    const color = COLOR_KEYS[e.key];
    if (color && selection) {
      mark("highlight", color, selection);
    } else if (e.key === "ArrowRight" || e.key === "PageDown") {
      go(page + 1);
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      go(page - 1);
    } else if (e.key === "Home") {
      go(1);
    } else if (e.key === "End") {
      go(pdf.numPages);
    } else if (e.key === "Escape") {
      if (findOpen) setFindOpen(false);
      else if (editingId) setEditingId(undefined);
      else if (tool !== "select") chooseTool("select");
      else if (selection || activeId) {
        document.getSelection()?.removeAllRanges();
        setActiveId(undefined);
      } else if (focusMode) toggleFocus();
      else onBack();
    } else return;
    e.preventDefault();
  }

  function onAnnotationClick(id: string | undefined) {
    if (id) {
      setActiveId(id);
      setPanel(true);
      if (window.innerWidth < 960) setSide(null);
    } else {
      setActiveId(undefined);
      if (focusMode) setFocusMode(false);
    }
  }

  const selectFromPanel = (a: Annotation) => {
    setActiveId(a.id);
    go(a.page);
  };

  const chrome = !focusMode;

  return (
    <div className="gm-reader" onKeyDown={onKeyDown}>
      {chrome && (
        <>
          <ReaderToolbar
            title={entry.name}
            page={page}
            numPages={pdf.numPages}
            scale={scale}
            zoom={zoom}
            rotation={rotation}
            layout={layout}
            cover={cover}
            tool={tool}
            sideOpen={side !== null}
            findOpen={findOpen}
            panelOpen={panel}
            highlightCount={annotations.length}
            readAloud={{
              supported: readAloud.supported,
              state: readAloud.state,
              rate: readAloud.rate,
              voices: readAloud.voices,
              voiceUri: readAloud.voiceUri,
              onStart: () => void readAloud.start(page),
              onPause: readAloud.pause,
              onResume: readAloud.resume,
              onStop: readAloud.stop,
              onRate: readAloud.setRate,
              onVoice: readAloud.setVoiceUri,
            }}
            ocr={{
              running: ocr.running,
              hasText: pdf.ocr.size > 0,
              onStart: () => void ocr.start(),
              onCancel: ocr.cancel,
              onDiscard: () => void ocr.discard(),
            }}
            onBack={onBack}
            onGoToPage={go}
            onToggleSide={toggleSide}
            onZoomIn={() => zoomBy(1)}
            onZoomOut={() => zoomBy(-1)}
            onZoom={setZoom}
            onRotate={rotate}
            onLayout={setLayout}
            onCover={setCover}
            onToggleFind={() => (findOpen ? setFindOpen(false) : openFind())}
            onTool={chooseTool}
            onSave={save}
            onDownloadOriginal={downloadOriginal}
            onDownloadHighlights={downloadHighlights}
            onPrint={print}
            onFocusMode={toggleFocus}
            onTogglePanel={togglePanel}
          />
          <ToolOptions
            tool={tool}
            highlightColor={highlightColor}
            pen={pen}
            text={textStyle}
            onHighlightColor={setHighlightColor}
            onPen={setPen}
            onText={setTextStyle}
          />
          <ScanBanner
            status={ocr.status}
            offer={ocr.scanned && !ocr.dismissed}
            onStart={() => void ocr.start()}
            onCancel={ocr.cancel}
            onDismiss={ocr.dismiss}
            onClear={ocr.clearStatus}
          />
          {findOpen && (
            <FindBar
              query={query}
              matchCase={matchCase}
              current={total > 0 ? (matchIndex % total) + 1 : 0}
              total={total}
              searching={searching}
              focusNonce={findFocus}
              onQuery={setQuery}
              onMatchCase={setMatchCase}
              onNext={() => moveMatch(1)}
              onPrev={() => moveMatch(-1)}
              onClose={() => setFindOpen(false)}
            />
          )}
        </>
      )}

      <div className="gm-reader-body">
        {chrome && side && (
          <ContentsPanel
            pdf={pdf}
            tab={side}
            outline={outline}
            page={page}
            rotation={rotation}
            onTab={setSide}
            onGoTo={go}
            onClose={() => setSide(null)}
          />
        )}

        {doc ? (
          <DocumentView
            pdf={pdf}
            zoom={zoom}
            rotation={rotation}
            layout={layout}
            cover={cover}
            annotations={annotations}
            activeId={activeId}
            editingId={editingId}
            tool={tool}
            pen={pen}
            handlers={handlers}
            find={find}
            initialPage={entry.page}
            goTo={goTo}
            onPageChange={handlePage}
            onScale={setScale}
            onZoomTo={onZoomTo}
            onSelection={handleSelection}
            onAnnotationClick={onAnnotationClick}
          />
        ) : (
          <div className="gm-doc" aria-busy="true" />
        )}

        {chrome && panel && (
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

      {selection && tool === "select" && (
        <SelectionToolbar
          selection={selection}
          color={highlightColor}
          onMark={(kind, color) => mark(kind, color, selection)}
          onCopy={copySelection}
        />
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

      {focusMode && (
        <button className="gm-focus-exit" onClick={toggleFocus} aria-label="Exit focus mode">
          <Minimize2 size={18} strokeWidth={1.75} aria-hidden="true" />
          Exit focus mode
        </button>
      )}

      {chrome && (
        <div className="gm-bar gm-bar-bottom">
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
      )}
    </div>
  );
}
