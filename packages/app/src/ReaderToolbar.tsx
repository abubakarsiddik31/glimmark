import type { Rotation } from "@glimmark/core";
import type { Layout, Tool, ZoomSetting } from "@glimmark/viewer";
import {
  ArrowLeft,
  Columns2,
  Download,
  Ellipsis,
  Eraser,
  Highlighter,
  Maximize2,
  Minus,
  MessageSquareText,
  PanelLeft,
  Pause,
  Pencil,
  Play,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  ScanText,
  Search,
  Square,
  Type,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import type { ReadAloudState } from "./useReadAloud";
import { MenuItem, MenuSeparator, Popover } from "./ui/Popover";

const ICON = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;
const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export interface ReadAloudControls {
  supported: boolean;
  state: ReadAloudState;
  rate: number;
  voices: SpeechSynthesisVoice[];
  voiceUri?: string;
  onStart(): void;
  onPause(): void;
  onResume(): void;
  onStop(): void;
  onRate(rate: number): void;
  onVoice(uri: string): void;
}

export interface OcrControls {
  /** Recognition is running. */
  running: boolean;
  /** Some pages already have recognized text. */
  hasText: boolean;
  onStart(): void;
  onCancel(): void;
  onDiscard(): void;
}

interface Props {
  title: string;
  page: number;
  numPages: number;
  scale: number;
  zoom: ZoomSetting;
  rotation: Rotation;
  layout: Layout;
  cover: boolean;
  tool: Tool;
  sideOpen: boolean;
  findOpen: boolean;
  panelOpen: boolean;
  highlightCount: number;
  readAloud: ReadAloudControls;
  ocr: OcrControls;
  onBack(): void;
  onGoToPage(page: number): void;
  onToggleSide(): void;
  onZoomIn(): void;
  onZoomOut(): void;
  onZoom(zoom: ZoomSetting): void;
  onRotate(direction: 1 | -1): void;
  onLayout(layout: Layout): void;
  onCover(cover: boolean): void;
  onToggleFind(): void;
  onTool(tool: Tool): void;
  onSave(): void;
  onDownloadOriginal(): void;
  onDownloadHighlights(format: "md" | "csv" | "json"): void;
  onPrint(): void;
  onFocusMode(): void;
  onTogglePanel(): void;
}

export function ReaderToolbar(p: Props) {
  const percent = `${Math.round(p.scale * 100)}%`;
  const toolButton = (tool: Tool, label: string, icon: React.ReactNode) => (
    <button
      className="gm-ghost gm-tool"
      aria-pressed={p.tool === tool}
      aria-label={label}
      title={label}
      onClick={() => p.onTool(p.tool === tool ? "select" : tool)}
    >
      {icon}
    </button>
  );

  return (
    <div className="gm-bar gm-bar-top" role="toolbar" aria-label="PDF tools">
      <button className="gm-ghost gm-tool" onClick={p.onBack} aria-label="Back to library">
        <ArrowLeft {...ICON} />
      </button>
      <button
        className="gm-ghost gm-tool"
        onClick={p.onToggleSide}
        aria-pressed={p.sideOpen}
        aria-label="Contents and pages"
        title="Contents and pages"
      >
        <PanelLeft {...ICON} />
      </button>
      <span className="gm-doc-title" title={p.title}>
        {p.title}
      </span>

      <PageBox key={p.page} page={p.page} numPages={p.numPages} onGo={p.onGoToPage} />

      <span className="gm-sep gm-hide-narrow" />

      <button
        className="gm-ghost gm-tool gm-hide-phone"
        onClick={p.onZoomOut}
        aria-label="Zoom out (Ctrl −)"
        title="Zoom out"
      >
        <Minus {...ICON} />
      </button>
      <Popover label="Zoom" text={percent} className="gm-zoom">
        {(close) => (
          <>
            <MenuItem
              radio
              checked={p.zoom.mode === "fit-width"}
              onClick={() => {
                p.onZoom({ mode: "fit-width" });
                close();
              }}
            >
              Fit to width
            </MenuItem>
            <MenuItem
              radio
              checked={p.zoom.mode === "fit-page"}
              onClick={() => {
                p.onZoom({ mode: "fit-page" });
                close();
              }}
            >
              Fit to page
            </MenuItem>
            <MenuSeparator />
            {ZOOM_PRESETS.map((s) => (
              <MenuItem
                key={s}
                radio
                checked={p.zoom.mode === "custom" && Math.abs(p.zoom.scale - s) < 0.005}
                onClick={() => {
                  p.onZoom({ mode: "custom", scale: s });
                  close();
                }}
              >
                {Math.round(s * 100)}%
              </MenuItem>
            ))}
          </>
        )}
      </Popover>
      <button
        className="gm-ghost gm-tool gm-hide-phone"
        onClick={p.onZoomIn}
        aria-label="Zoom in (Ctrl +)"
        title="Zoom in"
      >
        <Plus {...ICON} />
      </button>

      <span className="gm-sep gm-hide-narrow" />

      <button
        className="gm-ghost gm-tool gm-hide-narrow"
        onClick={() => p.onRotate(1)}
        aria-label="Rotate clockwise (Ctrl ])"
        title="Rotate clockwise"
      >
        <RotateCw {...ICON} />
      </button>
      <Popover label="Page view" icon={<Columns2 {...ICON} />} className="gm-hide-narrow">
        {(close) => (
          <>
            <MenuItem
              radio
              checked={p.layout === "single"}
              onClick={() => {
                p.onLayout("single");
                close();
              }}
            >
              One page
            </MenuItem>
            <MenuItem
              radio
              checked={p.layout === "two"}
              onClick={() => {
                p.onLayout("two");
                close();
              }}
            >
              Two pages
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              checked={p.cover}
              disabled={p.layout !== "two"}
              onClick={() => p.onCover(!p.cover)}
            >
              Show cover page alone
            </MenuItem>
          </>
        )}
      </Popover>

      <span className="gm-sep gm-hide-narrow" />

      <button
        className="gm-ghost gm-tool"
        onClick={p.onToggleFind}
        aria-pressed={p.findOpen}
        aria-label="Find in document (Ctrl F)"
        title="Find in document"
      >
        <Search {...ICON} />
      </button>
      <span className="gm-hide-narrow gm-group">
        {toolButton("highlight", "Highlight", <Highlighter {...ICON} />)}
        {toolButton("draw", "Draw", <Pencil {...ICON} />)}
        {toolButton("text", "Add text", <Type {...ICON} />)}
        {toolButton("erase", "Erase", <Eraser {...ICON} />)}
      </span>

      <span className="gm-spacer" />

      <Popover
        label="Read aloud"
        icon={<Volume2 {...ICON} />}
        pressed={p.readAloud.state !== "idle"}
        align="end"
        panel
        className="gm-hide-narrow"
      >
        {() => <ReadAloudMenu {...p.readAloud} />}
      </Popover>
      <Popover
        label="Text recognition"
        icon={<ScanText {...ICON} />}
        pressed={p.ocr.running}
        align="end"
        className="gm-hide-narrow"
      >
        {(close) => <OcrMenu {...p.ocr} close={close} />}
      </Popover>
      <Popover label="Save" icon={<Download {...ICON} />} align="end" className="gm-hide-narrow">
        {(close) => (
          <>
            <MenuItem
              shortcut="Ctrl S"
              onClick={() => {
                close();
                p.onSave();
              }}
            >
              Save with highlights and drawings
            </MenuItem>
            <MenuItem
              onClick={() => {
                close();
                p.onDownloadOriginal();
              }}
            >
              Download original PDF
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              onClick={() => {
                close();
                p.onDownloadHighlights("md");
              }}
            >
              Download highlights as Markdown
            </MenuItem>
            <MenuItem
              onClick={() => {
                close();
                p.onDownloadHighlights("csv");
              }}
            >
              Download highlights as CSV (spreadsheet)
            </MenuItem>
            <MenuItem
              onClick={() => {
                close();
                p.onDownloadHighlights("json");
              }}
            >
              Download highlights as JSON
            </MenuItem>
          </>
        )}
      </Popover>
      <button
        className="gm-ghost gm-tool gm-hide-narrow"
        onClick={p.onPrint}
        aria-label="Print (Ctrl P)"
        title="Print"
      >
        <Printer {...ICON} />
      </button>
      <button
        className="gm-ghost gm-tool gm-hide-narrow"
        onClick={p.onFocusMode}
        aria-label="Focus mode"
        title="Focus mode"
      >
        <Maximize2 {...ICON} />
      </button>

      <Popover
        label="More tools"
        icon={<Ellipsis {...ICON} />}
        caret={false}
        align="end"
        className="gm-only-narrow"
      >
        {(close) => {
          const run = (fn: () => void) => () => {
            close();
            fn();
          };
          return (
            <>
              <MenuItem
                icon={<Highlighter {...ICON} />}
                checked={p.tool === "highlight" || undefined}
                onClick={run(() => p.onTool("highlight"))}
              >
                Highlight
              </MenuItem>
              <MenuItem
                icon={<Pencil {...ICON} />}
                checked={p.tool === "draw" || undefined}
                onClick={run(() => p.onTool("draw"))}
              >
                Draw
              </MenuItem>
              <MenuItem
                icon={<Type {...ICON} />}
                checked={p.tool === "text" || undefined}
                onClick={run(() => p.onTool("text"))}
              >
                Add text
              </MenuItem>
              <MenuItem
                icon={<Eraser {...ICON} />}
                checked={p.tool === "erase" || undefined}
                onClick={run(() => p.onTool("erase"))}
              >
                Erase
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<RotateCw {...ICON} />} onClick={run(() => p.onRotate(1))}>
                Rotate clockwise
              </MenuItem>
              <MenuItem icon={<RotateCcw {...ICON} />} onClick={run(() => p.onRotate(-1))}>
                Rotate counterclockwise
              </MenuItem>
              <MenuItem
                icon={<Columns2 {...ICON} />}
                onClick={run(() => p.onLayout(p.layout === "two" ? "single" : "two"))}
              >
                {p.layout === "two" ? "One page view" : "Two page view"}
              </MenuItem>
              <MenuSeparator />
              <MenuItem
                icon={<Volume2 {...ICON} />}
                disabled={!p.readAloud.supported}
                onClick={run(() =>
                  p.readAloud.state === "idle" ? p.readAloud.onStart() : p.readAloud.onStop(),
                )}
              >
                {p.readAloud.state === "idle" ? "Read aloud" : "Stop reading"}
              </MenuItem>
              <MenuItem
                icon={<ScanText {...ICON} />}
                onClick={run(p.ocr.running ? p.ocr.onCancel : p.ocr.onStart)}
              >
                {p.ocr.running ? "Cancel text recognition" : "Recognize text"}
              </MenuItem>
              <MenuItem icon={<Download {...ICON} />} onClick={run(p.onSave)}>
                Save with highlights and drawings
              </MenuItem>
              <MenuItem
                icon={<Download {...ICON} />}
                onClick={run(() => p.onDownloadHighlights("md"))}
              >
                Highlights as Markdown
              </MenuItem>
              <MenuItem
                icon={<Download {...ICON} />}
                onClick={run(() => p.onDownloadHighlights("csv"))}
              >
                Highlights as CSV
              </MenuItem>
              <MenuItem icon={<Printer {...ICON} />} onClick={run(p.onPrint)}>
                Print
              </MenuItem>
              <MenuItem icon={<Maximize2 {...ICON} />} onClick={run(p.onFocusMode)}>
                Focus mode
              </MenuItem>
            </>
          );
        }}
      </Popover>

      <button
        className="gm-ghost gm-tool"
        onClick={p.onTogglePanel}
        aria-label={`Highlights (${p.highlightCount})`}
        aria-pressed={p.panelOpen}
        title="Highlights and notes"
      >
        <MessageSquareText {...ICON} />
        {p.highlightCount > 0 && <span className="gm-count">{p.highlightCount}</span>}
      </button>
    </div>
  );
}

function PageBox({
  page,
  numPages,
  onGo,
}: {
  page: number;
  numPages: number;
  onGo(page: number): void;
}) {
  const [draft, setDraft] = useState(String(page));
  const commit = () => {
    const n = Number.parseInt(draft, 10);
    if (Number.isFinite(n)) onGo(Math.min(Math.max(n, 1), numPages));
    else setDraft(String(page));
  };
  return (
    <span className="gm-pagebox">
      <label className="gm-sr" htmlFor="gm-page-input">
        Page number
      </label>
      <input
        id="gm-page-input"
        inputMode="numeric"
        value={draft}
        size={Math.max(2, String(numPages).length)}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            commit();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setDraft(String(page));
            e.currentTarget.blur();
          }
        }}
      />
      <span aria-hidden="true">/ {numPages}</span>
      <span className="gm-sr">of {numPages}</span>
    </span>
  );
}

function OcrMenu({ close, ...c }: OcrControls & { close(): void }) {
  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  return (
    <>
      {c.running ? (
        <MenuItem icon={<ScanText {...ICON} />} onClick={run(c.onCancel)}>
          Cancel text recognition
        </MenuItem>
      ) : (
        <MenuItem icon={<ScanText {...ICON} />} onClick={run(c.onStart)}>
          Recognize text in scanned pages
        </MenuItem>
      )}
      {c.hasText && (
        <MenuItem disabled={c.running} onClick={run(c.onDiscard)}>
          Discard recognized text
        </MenuItem>
      )}
      <p className="gm-menu-note">
        Makes scanned pages searchable and selectable. Runs on this device and stays here.
      </p>
    </>
  );
}

function ReadAloudMenu(c: ReadAloudControls) {
  if (!c.supported) {
    return <p className="gm-menu-note">Read aloud isn't available in this browser.</p>;
  }
  return (
    <div className="gm-aloud">
      <div className="gm-aloud-buttons">
        {c.state === "idle" ? (
          <button className="gm-primary" onClick={c.onStart}>
            <Play size={18} strokeWidth={1.75} aria-hidden="true" />
            Read from this page
          </button>
        ) : (
          <>
            {c.state === "speaking" ? (
              <button onClick={c.onPause}>
                <Pause size={18} strokeWidth={1.75} aria-hidden="true" />
                Pause
              </button>
            ) : (
              <button className="gm-primary" onClick={c.onResume}>
                <Play size={18} strokeWidth={1.75} aria-hidden="true" />
                Resume
              </button>
            )}
            <button onClick={c.onStop}>
              <Square size={16} strokeWidth={1.75} aria-hidden="true" />
              Stop
            </button>
          </>
        )}
      </div>
      <label>
        Speed {c.rate.toFixed(1)}×
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.1}
          value={c.rate}
          onChange={(e) => c.onRate(Number(e.target.value))}
        />
      </label>
      {c.voices.length > 0 && (
        <label>
          Voice
          <select value={c.voiceUri ?? ""} onChange={(e) => c.onVoice(e.target.value)}>
            <option value="">Default</option>
            {c.voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
