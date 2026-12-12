import type { Rotation } from "@glimmark/core";
import { forwardRef, useLayoutEffect, useRef, type CSSProperties } from "react";
import type { OcrWord } from "./types";
import { layoutWord, rotationTransform } from "./words";

interface Props {
  words: readonly OcrWord[];
  /** Page size in CSS pixels in the page's own orientation (before rotation). */
  width: number;
  height: number;
  rotation: Rotation;
}

/**
 * An invisible, selectable text layer for a page whose text came from recognition. It is the
 * counterpart of the PDF.js text layer: one absolutely positioned element per word, laid out in
 * the page's own orientation and then turned with the page, so selection rectangles come out
 * right at any zoom and rotation.
 */
export const OcrTextLayer = forwardRef<HTMLDivElement, Props>(function OcrTextLayer(
  { words, width, height, rotation },
  ref,
) {
  const inner = useRef<HTMLDivElement>(null);

  // Stretch or squeeze each word so its text exactly covers the box the engine found.
  // Reads happen before writes so the browser lays out once.
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const spans = Array.from(el.children) as HTMLElement[];
    const natural = spans.map((s) => s.offsetWidth);
    spans.forEach((s, i) => {
      const target = words[i] ? words[i].w * width : 0;
      const k = natural[i]! > 0 && target > 0 ? target / natural[i]! : 1;
      s.style.transform = `scaleX(${k.toFixed(4)})`;
    });
  }, [words, width]);

  const turned: CSSProperties = {
    width,
    height,
    transform: rotationTransform(rotation, width, height),
  };

  return (
    <div ref={ref} className="textLayer gm-ocr-layer" data-ocr="true">
      <div ref={inner} className="gm-ocr-turn" style={turned}>
        {words.map((word, i) => {
          const box = layoutWord(word, width, height);
          return (
            <span
              key={i}
              style={{
                left: box.left,
                top: box.top,
                fontSize: box.fontSize,
              }}
            >
              {word.text}
              {/* Carries the space between words into copied and highlighted text. */}
              {i < words.length - 1 && <i className="gm-ocr-gap"> </i>}
            </span>
          );
        })}
      </div>
    </div>
  );
});
