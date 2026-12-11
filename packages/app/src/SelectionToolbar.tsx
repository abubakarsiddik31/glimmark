import { HIGHLIGHT_COLORS, type HighlightColor } from "@glimmark/core";
import { Copy } from "lucide-react";
import type { SelectionInfo } from "@glimmark/viewer";

const LABEL: Record<HighlightColor, string> = {
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  pink: "Coral",
  orange: "Orange",
};

interface Props {
  selection: SelectionInfo;
  onColor(color: HighlightColor): void;
  onCopy(): void;
}

const WIDTH = 288;
const HEIGHT = 52;

/** Floating toolbar shown above (or below) the current text selection. */
export function SelectionToolbar({ selection, onColor, onCopy }: Props) {
  const { anchor } = selection;
  const centre = anchor.left + anchor.width / 2;
  const left = Math.min(Math.max(centre - WIDTH / 2, 8), window.innerWidth - WIDTH - 8);
  const above = anchor.top - HEIGHT - 8;
  const top = above >= 56 ? above : anchor.top + anchor.height + 12;

  return (
    <div
      className="gm-toolbar"
      role="toolbar"
      aria-label="Highlight selection"
      style={{ left, top, width: WIDTH }}
      // Keep the text selected while pressing toolbar buttons.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {HIGHLIGHT_COLORS.map((color, i) => (
        <button
          key={color}
          className="gm-swatch"
          onClick={() => onColor(color)}
          aria-label={`Highlight ${LABEL[color]} (${i + 1})`}
          title={`${LABEL[color]} (${i + 1})`}
        >
          <span style={{ background: `var(--hl-${color})` }} />
        </button>
      ))}
      <span className="gm-toolbar-sep" aria-hidden="true" />
      <button className="gm-swatch gm-toolbar-icon" onClick={onCopy} aria-label="Copy text">
        <Copy size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
