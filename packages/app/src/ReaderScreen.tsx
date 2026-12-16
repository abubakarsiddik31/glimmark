import {
  activeAnnotations,
  addAnnotation,
  bookmarkOnPage,
  boundsOf,
  exportAnnotatedPdf,
  highlightsToCsv,
  highlightsToJson,
  highlightsToMarkdown,
  hitTestAnnotation,
  liveAnnotations,
  liveBookmarks,
  normalizeRotation,
  removeAnnotation,
  renameBookmark,
  restoreAnnotation,
  setReadingPosition,
  stepZoom,
  toggleBookmark,
  updateAnnotation,
  type Annotation,
  type AnnotationKind,
  type HighlightColor,
} from "@glimmark/core";
import {
  DocumentView,
  findInPdf,
  firstPageSize,
  getOutline,
  type FindOptions,
  type LoadedPdf,
  type OutlineNode,
  type PageMatchCount,
  type Pen,
  type SelectionInfo,
  type Tool,
  type ToolHandlers,
  type ZoomSetting,
} from "@glimmark/viewer";
import { Bookmark as BookmarkIcon, BookmarkCheck, Keyboard, Minimize2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { clock } from "./clock";
import { ContentsPanel, type SideTab } from "./ContentsPanel";
import { isQuotaError, OUT_OF_SPACE } from "./errors";
import { downloadText, exportFile, printPdf, saveAs } from "./exporting";
import { FindBar } from "./FindBar";
import { HighlightsPanel } from "./HighlightsPanel";
import { resolveKey, typingTarget, type KeyAction } from "./keymap";
import { stepPage } from "./navigation";
import type { ExportHandler } from "./platform";
import { ReaderToolbar } from "./ReaderToolbar";
import { ScanBanner } from "./ScanBanner";
import { SelectionToolbar } from "./SelectionToolbar";
import { ShortcutsDialog } from "./ShortcutsDialog";
import type { LibraryEntry, Storage } from "./storage";
import type { SyncManager } from "./sync/SyncManager";
import { describeStatus, useSyncStatus } from "./sync/useSyncStatus";
import { ToolOptions, type TextStyle } from "./ToolOptions";
import type { ToastApi } from "./ui/Toast";
import { useGlimmarkDoc } from "./useGlimmarkDoc";
import { useOcr, type OcrEngineFactory } from "./useOcr";
import { usePref } from "./usePref";
import { useReadAloud } from "./useReadAloud";
import { useViewPrefs } from "./viewPrefs";

interface Props {
  storage: Storage;
  manager: SyncManager;
  deviceId: string;
  entry: LibraryEntry;
  pdf: LoadedPdf;
  /** A mark to select as soon as the document's marks are loaded. */
  focusAnnotation?: string;
  folderName?: string;
  /** Host-provided text recognition; the shared browser engine is used when absent. */
  createOcrEngine?: OcrEngineFactory;
  /** Host-provided save and print; the browser's own are used when absent. */
  exporter?: ExportHandler;
  toast: ToastApi;
  onBack(): void;
  /** The reader moved: the page and how far down it (0..1). */
  onPosition(page: number, offset: number): void;
  /** Ask for access to the sync folder again. */
  onReconnect(): void;
}

const clampScale = (s: number) => Math.min(5, Math.max(0.25, Math.round(s * 100) / 100));
const coarsePointer = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;
/** A stylus is hovering over or touching the page. Its selections have no finger-sized handles. */
const penNear = () => !!document.querySelector(".gm-doc[data-pen]");

export function ReaderScreen({
  storage,
  manager,
  deviceId,
  entry,
  pdf,
  focusAnnotation,
  folderName,
  createOcrEngine,
  exporter,
  toast,
  onBack,
  onPosition,
  onReconnect,
}: Props) {
  const { doc, update, adopt, flush, saveError } = useGlimmarkDoc(
    storage,
    pdf.fingerprint,
    entry.name,
  );
  const status = useSyncStatus(manager);
  const docReady = !!doc;
  const fingerprint = pdf.fingerprint;

  useEffect(() => {
    document.title = `${entry.name} · Glimmark`;
    return () => {
      document.title = "Glimmark";
    };
  }, [entry.name]);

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
  const [view, setView] = useViewPrefs(fingerprint);
  const { zoom, layout, cover, rotation } = view;
  const setZoom = useCallback((z: ZoomSetting) => setView({ zoom: z }), [setView]);
  const [scale, setScale] = useState(1);
  const [page, setPage] = useState(entry.page);
  const pageRef = useRef(page);
  const [goTo, setGoTo] = useState<{ page: number; nonce: number }>();
  const [focusMode, setFocusMode] = useState(false);
  /** Bars hidden by a tap on a touch screen. */
  const [immersive, setImmersive] = useState(false);
  const [aspect, setAspect] = useState(1.3);
  const [helpOpen, setHelpOpen] = useState(false);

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

  // Keyed on the map, not the document: saving the reading position must not rebuild the list
  // (and with it every page).
  const annotationMap = doc?.annotations;
  const annotations = useMemo(
    () => (annotationMap ? liveAnnotations(annotationMap) : []),
    [annotationMap],
  );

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

  // --- Navigation ----------------------------------------------------------------------------
  const handlePage = useCallback(
    (p: number, offset: number) => {
      setPage(p);
      onPosition(p, offset);
      update((d) => setReadingPosition(d, { page: p, offset }, deviceId, clock.tick()));
    },
    [onPosition, update, deviceId],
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

  // --- Bookmarks -----------------------------------------------------------------------------
  const bookmarks = useMemo(() => (doc ? liveBookmarks(doc) : []), [doc]);
  const bookmarked = !!doc && !!bookmarkOnPage(doc, page);
  const toggleBookmarkHere = () => {
    const on = !bookmarked;
    update((d) => toggleBookmark(d, page, deviceId, clock.tick()));
    toast.show(on ? `Bookmarked page ${page}.` : `Removed the bookmark on page ${page}.`);
  };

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
    (s: number) => setView({ zoom: { mode: "custom", scale: clampScale(s) } }),
    [setView],
  );
  const zoomBy = (direction: 1 | -1) => onZoomTo(stepZoom(scale, direction));
  const rotate = (direction: 1 | -1) =>
    setView({ rotation: normalizeRotation(rotation + direction * 90) });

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
          clock.tick(),
        ),
      );
      document.getSelection()?.removeAllRanges();
      setSelection(null);
      setActiveId(id);
      toast.show(kind === "highlight" ? "Highlight saved" : "Mark saved", {
        action: {
          label: "Undo",
          run: () => update((d) => removeAnnotation(d, id, deviceId, clock.tick())),
        },
      });
    },
    [update, deviceId, toast],
  );

  const remove = useCallback(
    (id: string) => {
      update((d) => removeAnnotation(d, id, deviceId, clock.tick()));
      setActiveId(undefined);
      toast.show("Deleted", {
        action: {
          label: "Undo",
          run: () => update((d) => restoreAnnotation(d, id, deviceId, clock.tick())),
        },
      });
    },
    [update, deviceId, toast],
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
          clock.tick(),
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
          clock.tick(),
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
      update((d) =>
        hits.reduce((acc, a) => removeAnnotation(acc, a.id, deviceId, clock.tick()), d),
      );
    },
    onTextCommit(id, text, size) {
      setEditingId(undefined);
      const current = doc?.annotations[id];
      if (!current) return;
      if (!text.trim()) {
        update((d) => removeAnnotation(d, id, deviceId, clock.tick()));
        return;
      }
      const rect = current.rects[0];
      update((d) =>
        updateAnnotation(
          d,
          id,
          { text, quote: text, rects: rect ? [{ ...rect, h: size.h }] : current.rects },
          deviceId,
          clock.tick(),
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
          clock.tick(),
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
    task().catch((error: unknown) => {
      const protectedFile = /encrypt/i.test(
        `${(error as Error | undefined)?.name} ${(error as Error | undefined)?.message}`,
      );
      toast.show(
        protectedFile
          ? "Saving a copy with your marks isn't available for password-protected PDFs yet. You can still download the original."
          : `Couldn't ${label}. Try again.`,
        { tone: "error" },
      );
    });
  };

  function save() {
    attempt("save the PDF", async () => {
      if (await saveAs(await annotatedBytes(), entry.name, exporter)) toast.show("Saved");
    });
  }
  function print() {
    attempt("print the PDF", async () => printPdf(await annotatedBytes(), exporter));
  }
  function downloadOriginal() {
    attempt("download the PDF", async () => {
      const original = await storage.getPdf(entry.id);
      if (original) await exportFile(original, `${entry.name}.pdf`, "application/pdf", exporter);
    });
  }
  const downloadHighlights = (format: "md" | "csv" | "json" = "md") => {
    if (!doc) return;
    const titled = { ...doc, title: entry.name };
    const text =
      format === "csv"
        ? highlightsToCsv(titled)
        : format === "json"
          ? highlightsToJson(titled)
          : highlightsToMarkdown(titled);
    attempt("save the highlights", () =>
      downloadText(text, `${entry.name} highlights`, format, exporter),
    );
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
  function perform(action: KeyAction) {
    switch (action.type) {
      case "find":
        return openFind();
      case "print":
        return print();
      case "save":
        return save();
      case "go-to-page-box":
        return document.getElementById("gm-page-input")?.focus();
      case "zoom":
        return zoomBy(action.direction);
      case "zoom-actual":
        return onZoomTo(1);
      case "rotate":
        return rotate(action.direction);
      case "help":
        return setHelpOpen(true);
      case "bookmark":
        return toggleBookmarkHere();
      case "tool":
        return chooseTool(tool === action.tool ? "select" : action.tool);
      case "color":
        return mark("highlight", action.color, selection);
      case "page": {
        const spread = { layout, cover, numPages: pdf.numPages };
        if (action.to === "first") return go(1);
        if (action.to === "last") return go(pdf.numPages);
        return go(stepPage(page, action.to === "next" ? 1 : -1, spread));
      }
      case "escape":
        if (findOpen) setFindOpen(false);
        else if (editingId) setEditingId(undefined);
        else if (tool !== "select") chooseTool("select");
        else if (selection || activeId) {
          document.getSelection()?.removeAllRanges();
          setActiveId(undefined);
        } else if (focusMode) toggleFocus();
        else if (immersive) setImmersive(false);
        else onBack();
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.defaultPrevented) return;
    const target = e.target;
    if (target instanceof HTMLElement && target.closest("dialog")) return;
    const withCtrl = e.ctrlKey || e.metaKey;
    // Typing belongs to the field. Ctrl shortcuts (find, save, zoom…) still work from one.
    if (typingTarget(target) && !withCtrl) return;
    const action = resolveKey(e, selection !== null);
    if (!action) return;
    // A button or link with focus keeps Space and Enter; everything resolved here is safe to claim.
    e.preventDefault();
    perform(action);
  }
  // One listener for the whole page: keys work whatever has focus, not only inside the reader.
  const keyHandler = useRef(onKeyDown);
  useEffect(() => {
    keyHandler.current = onKeyDown;
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandler.current(e);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  function onAnnotationClick(id: string | undefined, pointerType?: string) {
    if (id) {
      setActiveId(id);
      setPanel(true);
      setImmersive(false);
      if (window.innerWidth < 960) setSide(null);
    } else {
      setActiveId(undefined);
      if (focusMode) setFocusMode(false);
      // On a touch screen a tap on the page hides or brings back the bars. A pen tap is usually
      // a missed selection or a click-to-deselect, so it leaves the bars alone.
      else if (coarsePointer() && pointerType !== "pen") setImmersive((on) => !on);
    }
  }

  const selectFromPanel = (a: Annotation) => {
    setActiveId(a.id);
    go(a.page);
  };

  // Opened from a highlight search: select that mark once its marks are loaded. The reader already
  // opened on its page.
  const [focusPending, setFocusPending] = useState(!!focusAnnotation);
  if (focusPending && doc) {
    setFocusPending(false);
    const mark = focusAnnotation ? doc.annotations[focusAnnotation] : undefined;
    if (mark && !mark.deleted) setActiveId(mark.id);
  }

  // Page changes are announced to screen readers once scrolling settles, not on every step.
  const [spoken, setSpoken] = useState(page);
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(page), 700);
    return () => clearTimeout(timer);
  }, [page]);

  const chrome = !focusMode && !immersive;
  const actionable = status.kind === "needs-permission" || status.kind === "error";
  const chipTone =
    status.kind === "error" || status.kind === "needs-permission"
      ? "warn"
      : status.kind === "idle" && status.lastSynced
        ? "ok"
        : undefined;

  return (
    <div className="gm-reader" data-chrome={chrome}>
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
            onLayout={(next) => setView({ layout: next })}
            onCover={(next) => setView({ cover: next })}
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
          {saveError !== undefined && (
            <div className="gm-notice" data-kind="error" role="alert">
              <div className="gm-notice-body">
                <strong>Your latest changes aren't saved yet.</strong>
                <span className="gm-notice-hint">
                  {isQuotaError(saveError)
                    ? OUT_OF_SPACE
                    : "Glimmark couldn't write to this device's storage."}{" "}
                  They stay on screen while this page is open.
                </span>
              </div>
              <button onClick={flush}>Try again</button>
            </div>
          )}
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
            bookmarks={bookmarks}
            onTab={setSide}
            onGoTo={go}
            onRenameBookmark={(id, label) =>
              update((d) => renameBookmark(d, id, label, deviceId, clock.tick()))
            }
            onRemoveBookmark={(p) => update((d) => toggleBookmark(d, p, deviceId, clock.tick()))}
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
            initialOffset={entry.offset}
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
                updateAnnotation(d, id, { note: note || undefined }, deviceId, clock.tick()),
              )
            }
            onColor={(id, color) =>
              update((d) => updateAnnotation(d, id, { color }, deviceId, clock.tick()))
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
          touch={coarsePointer() && !penNear()}
          onMark={(kind, color) => mark(kind, color, selection)}
          onCopy={copySelection}
        />
      )}

      {immersive && !focusMode && (
        <div className="gm-page-pill" aria-hidden="true">
          {page} / {pdf.numPages}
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
            aria-valuetext={`Page ${page} of ${pdf.numPages}`}
            onChange={(e) => go(Number(e.target.value))}
          />
          <span className="gm-pageno" aria-hidden="true">
            {page} / {pdf.numPages}
          </span>
          <button
            className="gm-ghost gm-tool"
            onClick={toggleBookmarkHere}
            disabled={!doc}
            aria-pressed={bookmarked}
            aria-label={
              bookmarked ? `Remove the bookmark on page ${page} (B)` : `Bookmark page ${page} (B)`
            }
            title={bookmarked ? "Remove bookmark (B)" : "Bookmark this page (B)"}
          >
            {bookmarked ? (
              <BookmarkCheck size={20} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <BookmarkIcon size={20} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
          <span className="gm-sr" role="status">
            Page {spoken} of {pdf.numPages}
          </span>
          {actionable ? (
            <button
              className="gm-chip gm-chip-button"
              data-tone={chipTone}
              onClick={
                status.kind === "needs-permission" ? onReconnect : () => void manager.syncAll()
              }
              title={
                status.kind === "needs-permission"
                  ? "Allow access to the sync folder"
                  : "Try syncing again"
              }
            >
              {describeStatus(status, folderName)}
              {status.kind === "error" && <span className="gm-chip-action">Retry</span>}
            </button>
          ) : (
            <span className="gm-chip" data-tone={chipTone}>
              {describeStatus(status, folderName)}
            </span>
          )}
          <button
            className="gm-ghost gm-tool gm-hide-narrow"
            onClick={() => setHelpOpen(true)}
            aria-label="Keyboard shortcuts (?)"
            title="Keyboard shortcuts (?)"
          >
            <Keyboard size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      {helpOpen && <ShortcutsDialog onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
