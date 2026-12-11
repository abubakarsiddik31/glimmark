import { HIGHLIGHT_COLORS, colorToCss, type HighlightColor } from "@glimmark/core";
import type { Pen, Tool } from "@glimmark/viewer";

export const INK_COLORS = [
  { value: "#1c1917", name: "Black" },
  { value: "#d92d20", name: "Red" },
  { value: "#f79009", name: "Orange" },
  { value: "#079455", name: "Green" },
  { value: "#1570ef", name: "Blue" },
  { value: "#7a5af8", name: "Purple" },
  { value: "#d444a8", name: "Pink" },
];

export const PEN_WIDTHS = [
  { value: 0.0025, name: "Thin" },
  { value: 0.005, name: "Medium" },
  { value: 0.01, name: "Thick" },
];

export const TEXT_SIZES = [
  { value: 0.014, name: "Small" },
  { value: 0.02, name: "Medium" },
  { value: 0.03, name: "Large" },
];

const MARKER_NAME: Record<HighlightColor, string> = {
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  pink: "Coral",
  orange: "Orange",
};

export interface TextStyle {
  color: string;
  size: number;
}

interface Props {
  tool: Tool;
  highlightColor: HighlightColor;
  pen: Pen;
  text: TextStyle;
  onHighlightColor(color: HighlightColor): void;
  onPen(pen: Pen): void;
  onText(style: TextStyle): void;
}

/** The row under the toolbar that shows the colors and sizes of the active tool. */
export function ToolOptions({
  tool,
  highlightColor,
  pen,
  text,
  onHighlightColor,
  onPen,
  onText,
}: Props) {
  if (tool === "select") return null;

  return (
    <div className="gm-options" role="group" aria-label="Tool options">
      {tool === "highlight" && (
        <>
          <span className="gm-options-label">Select text to highlight it</span>
          <Swatches
            label="Highlight color"
            items={HIGHLIGHT_COLORS.map((c) => ({ value: c, name: MARKER_NAME[c] }))}
            value={highlightColor}
            onChange={(c) => onHighlightColor(c as HighlightColor)}
          />
        </>
      )}

      {tool === "draw" && (
        <>
          <span className="gm-options-label">Draw on the page</span>
          <Swatches
            label="Pen color"
            items={INK_COLORS}
            value={pen.color}
            onChange={(color) => onPen({ ...pen, color })}
          />
          <Choices
            label="Pen thickness"
            items={PEN_WIDTHS}
            value={pen.width}
            onChange={(width) => onPen({ ...pen, width })}
            render={(v) => (
              <span
                className="gm-line-sample"
                style={{ height: Math.max(2, v * 400), background: colorToCss(pen.color) }}
              />
            )}
          />
        </>
      )}

      {tool === "text" && (
        <>
          <span className="gm-options-label">Click the page to add text</span>
          <Swatches
            label="Text color"
            items={INK_COLORS}
            value={text.color}
            onChange={(color) => onText({ ...text, color })}
          />
          <Choices
            label="Text size"
            items={TEXT_SIZES}
            value={text.size}
            onChange={(size) => onText({ ...text, size })}
            render={(v) => <span style={{ fontSize: 10 + v * 400, lineHeight: 1 }}>A</span>}
          />
        </>
      )}

      {tool === "erase" && (
        <span className="gm-options-label">
          Click or drag over a highlight, drawing or text to remove it
        </span>
      )}
    </div>
  );
}

function Swatches({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { value: string; name: string }[];
  value: string;
  onChange(value: string): void;
}) {
  return (
    <div className="gm-swatches" role="radiogroup" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.value}
          className="gm-dot"
          role="radio"
          aria-checked={item.value === value}
          aria-label={item.name}
          title={item.name}
          onClick={() => onChange(item.value)}
        >
          <span style={{ background: colorToCss(item.value) }} />
        </button>
      ))}
    </div>
  );
}

function Choices({
  label,
  items,
  value,
  onChange,
  render,
}: {
  label: string;
  items: { value: number; name: string }[];
  value: number;
  onChange(value: number): void;
  render(value: number): React.ReactNode;
}) {
  return (
    <div className="gm-choices" role="radiogroup" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.value}
          role="radio"
          aria-checked={item.value === value}
          aria-label={item.name}
          title={item.name}
          onClick={() => onChange(item.value)}
        >
          {render(item.value)}
        </button>
      ))}
    </div>
  );
}
