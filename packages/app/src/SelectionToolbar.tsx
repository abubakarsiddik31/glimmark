import { HIGHLIGHT_COLORS, type AnnotationKind, type HighlightColor } from "@glimmark/core";
import type { SelectionInfo } from "@glimmark/viewer";
import { Copy, Strikethrough, Underline } from "lucide-react";

const LABEL: Record<HighlightColor, string> = {
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  pink: "Coral",
  orange: "Orange",
};

interface Props {
  selection: SelectionInfo;
  /** The color used by underline and strikethrough. */
  color: HighlightColor;
  /** A touch screen: its selection handles hang below the text, so keep clear of them. */
  touch?: boolean;
  onMark(kind: AnnotationKind, color: HighlightColor): void;
  onCopy(): void;
}

const WIDTH = 372;
const HEIGHT = 52;

/** Floating toolbar shown above (or below) the current text selection. */
export function SelectionToolbar({ selection, color, touch = false, onMark, onCopy }: Props) {
  const { anchor } = selection;
  const centre = anchor.left + anchor.width / 2;
  const width = Math.min(WIDTH, window.innerWidth - 16);
  const left = Math.min(Math.max(centre - width / 2, 8), window.innerWidth - width - 8);
  const above = anchor.top - HEIGHT - 8;
  // Below the text, the drag handles and magnifier of a touch selection need about 48px.
  const gapBelow = touch ? 56 : 12;
  const top = above >= 56 ? above : anchor.top + anchor.height + gapBelow;

  return (
    <div
      className="gm-toolbar"
      role="toolbar"
      aria-label="Mark selection"
      style={{ left, top, width }}
      // Keep the text selected while pressing toolbar buttons.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {HIGHLIGHT_COLORS.map((c, i) => (
        <button
          key={c}
          className="gm-swatch"
          onClick={() => onMark("highlight", c)}
          aria-label={`Highlight ${LABEL[c]} (${i + 1})`}
          title={`${LABEL[c]} (${i + 1})`}
        >
          <span style={{ background: `var(--hl-${c})` }} />
        </button>
      ))}
      <span className="gm-toolbar-sep" aria-hidden="true" />
      <button
        className="gm-swatch gm-toolbar-icon"
        onClick={() => onMark("underline", color)}
        aria-label="Underline"
        title="Underline"
      >
        <Underline size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button
        className="gm-swatch gm-toolbar-icon"
        onClick={() => onMark("strike", color)}
        aria-label="Strikethrough"
        title="Strikethrough"
      >
        <Strikethrough size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button className="gm-swatch gm-toolbar-icon" onClick={onCopy} aria-label="Copy text">
        <Copy size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
