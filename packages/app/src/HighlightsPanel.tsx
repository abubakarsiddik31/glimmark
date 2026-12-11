import { HIGHLIGHT_COLORS, colorToCss, type Annotation, type HighlightColor } from "@glimmark/core";
import { Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface Props {
  annotations: Annotation[];
  activeId?: string;
  onSelect(annotation: Annotation): void;
  onNote(id: string, note: string): void;
  onColor(id: string, color: HighlightColor): void;
  onDelete(id: string): void;
  onClose(): void;
}

export function HighlightsPanel({
  annotations,
  activeId,
  onSelect,
  onNote,
  onColor,
  onDelete,
  onClose,
}: Props) {
  return (
    <aside className="gm-panel" aria-label="Highlights">
      <header className="gm-panel-head">
        <h2>Highlights</h2>
        <span className="gm-chip">{annotations.length}</span>
        <span className="gm-spacer" />
        <button className="gm-ghost" onClick={onClose} aria-label="Close highlights">
          <X size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      {annotations.length === 0 ? (
        <div className="gm-panel-empty">
          <h3>No highlights yet</h3>
          <p>Select text in the page to mark it.</p>
        </div>
      ) : (
        <ul className="gm-panel-list">
          {annotations.map((a) => (
            <HighlightItem
              key={a.id}
              annotation={a}
              active={a.id === activeId}
              onSelect={() => onSelect(a)}
              onNote={(note) => onNote(a.id, note)}
              onColor={(color) => onColor(a.id, color)}
              onDelete={() => onDelete(a.id)}
            />
          ))}
        </ul>
      )}
    </aside>
  );
}

interface ItemProps {
  annotation: Annotation;
  active: boolean;
  onSelect(): void;
  onNote(note: string): void;
  onColor(color: HighlightColor): void;
  onDelete(): void;
}

function HighlightItem({ annotation: a, active, onSelect, onNote, onColor, onDelete }: ItemProps) {
  const ref = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <li
      ref={ref}
      className="gm-hl-item"
      data-active={active}
      style={{ ["--c" as string]: colorToCss(a.color) }}
    >
      <button className="gm-hl-quote" onClick={onSelect}>
        <span className="gm-hl-page">Page {a.page}</span>
        <q>{a.quote || (a.kind === "ink" ? "Drawing" : (a.text ?? ""))}</q>
      </button>

      <NoteField
        key={a.note ?? ""}
        id={`note-${a.id}`}
        page={a.page}
        initial={a.note ?? ""}
        expanded={active}
        onCommit={onNote}
      />

      <div className="gm-hl-actions">
        {(a.kind === "highlight" || a.kind === "underline" || a.kind === "strike") &&
          HIGHLIGHT_COLORS.map((color) => (
            <button
              key={color}
              className="gm-dot"
              aria-label={`Change to ${color}`}
              aria-pressed={color === a.color}
              onClick={() => onColor(color)}
            >
              <span style={{ background: `var(--hl-${color})` }} />
            </button>
          ))}
        <span className="gm-spacer" />
        <button className="gm-ghost" onClick={onDelete} aria-label="Delete highlight">
          <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

interface NoteFieldProps {
  id: string;
  page: number;
  initial: string;
  expanded: boolean;
  onCommit(note: string): void;
}

/** Remounted (via `key`) when the saved note changes elsewhere, so it never needs to sync state in an effect. */
function NoteField({ id, page, initial, expanded, onCommit }: NoteFieldProps) {
  const [note, setNote] = useState(initial);
  return (
    <>
      <label className="gm-sr" htmlFor={id}>
        Note for highlight on page {page}
      </label>
      <textarea
        id={id}
        className="gm-note"
        rows={expanded || note ? 2 : 1}
        placeholder="Add a note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => note !== initial && onCommit(note)}
      />
    </>
  );
}
