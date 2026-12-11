import {
  colorToCss,
  rotateRect,
  unrotatePoint,
  type Annotation,
  type Rotation,
} from "@glimmark/core";
import { useRef, useState } from "react";
import type { ToolHandlers } from "./types";

interface Props {
  annotation: Annotation;
  rotation: Rotation;
  /** The page's unrotated size in CSS pixels. */
  baseW: number;
  baseH: number;
  active: boolean;
  editing: boolean;
  movable: boolean;
  clickable: boolean;
  handlers: ToolHandlers;
}

/** A text box on a page. It lays out in the page's own orientation and is turned with the page. */
export function TextBox({
  annotation: a,
  rotation,
  baseW,
  baseH,
  active,
  editing,
  movable,
  clickable,
  handlers,
}: Props) {
  const rect = a.rects[0];
  const [text, setText] = useState(a.text ?? "");
  const [drag, setDrag] = useState<{ dx: number; dy: number }>();
  const start = useRef<{ x: number; y: number; moved: boolean } | undefined>(undefined);
  const field = useRef<HTMLTextAreaElement>(null);
  if (!rect) return null;

  const shown = rotateRect(rect, rotation);
  const boxW = rect.w * baseW;
  const boxH = rect.h * baseH;
  const turn =
    rotation === 90
      ? `translate(${boxH}px, 0) rotate(90deg)`
      : rotation === 180
        ? `translate(${boxW}px, ${boxH}px) rotate(180deg)`
        : rotation === 270
          ? `translate(0, ${boxW}px) rotate(270deg)`
          : undefined;

  function commit() {
    const el = field.current;
    const size = { w: rect!.w, h: el ? Math.max(el.scrollHeight, 1) / baseH : rect!.h };
    handlers.onTextCommit(a.id, text, size);
  }

  function onPointerDown(e: React.PointerEvent) {
    if (editing || !movable) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, moved: false };
  }

  function onPointerMove(e: React.PointerEvent) {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) > 4) s.moved = true;
    if (s.moved) setDrag({ dx, dy });
  }

  function onPointerUp() {
    const s = start.current;
    start.current = undefined;
    if (!s) return;
    if (!s.moved) {
      handlers.onEditText(a.id);
    } else if (drag) {
      // Displayed movement as a vector, back into the page's own orientation.
      const w = rotation % 180 ? baseH : baseW;
      const h = rotation % 180 ? baseW : baseH;
      const origin = unrotatePoint({ x: 0.5, y: 0.5 }, rotation);
      const end = unrotatePoint({ x: 0.5 + drag.dx / w, y: 0.5 + drag.dy / h }, rotation);
      handlers.onTextMove(a.id, {
        x: Math.min(1 - rect!.w, Math.max(0, rect!.x + end.x - origin.x)),
        y: Math.min(1 - rect!.h, Math.max(0, rect!.y + end.y - origin.y)),
      });
    }
    setDrag(undefined);
  }

  const fontPx = (a.fontSize ?? 0.02) * baseH;

  return (
    <div
      className="gm-textbox"
      data-active={active}
      data-editing={editing}
      data-clickable={clickable}
      style={{
        left: `${shown.x * 100}%`,
        top: `${shown.y * 100}%`,
        width: `${shown.w * 100}%`,
        height: `${shown.h * 100}%`,
        transform: drag ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      <div
        className="gm-textbox-inner"
        style={{
          width: boxW,
          height: boxH,
          fontSize: fontPx,
          color: colorToCss(a.color),
          transform: turn,
        }}
      >
        {editing ? (
          <textarea
            ref={field}
            autoFocus
            aria-label="Text box"
            value={text}
            style={{ fontSize: fontPx, color: colorToCss(a.color) }}
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") e.currentTarget.blur();
            }}
          />
        ) : (
          <span>{a.text}</span>
        )}
      </div>
    </div>
  );
}
