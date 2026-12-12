import { useEffect, useRef, useState } from "react";
import { isPdfFile, pickedFromFile, type PickedPdf } from "./platform";

export interface DroppedFiles {
  pdfs: PickedPdf[];
  /** Names of dropped files that are not PDFs. */
  skipped: string[];
}

/** Split what was dropped into PDFs and everything else. */
export function sortDropped(files: ArrayLike<File>): DroppedFiles {
  const all = Array.from(files);
  return {
    pdfs: all.filter(isPdfFile).map(pickedFromFile),
    skipped: all.filter((f) => !isPdfFile(f)).map((f) => f.name),
  };
}

const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");

/**
 * Accept files dropped anywhere on the window. Returns whether a drag with files is over the
 * page, so the screen can show where to drop.
 */
export function useFileDrop(onDrop: (dropped: DroppedFiles) => void): boolean {
  const [dragging, setDragging] = useState(false);
  const handler = useRef(onDrop);
  useEffect(() => {
    handler.current = onDrop;
  });

  useEffect(() => {
    // dragenter/dragleave also fire for every child element, so count how deep we are.
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      depth += 1;
      setDragging(true);
    };
    const over = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const leave = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      if (e.dataTransfer?.files.length) handler.current(sortDropped(e.dataTransfer.files));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);

  return dragging;
}
