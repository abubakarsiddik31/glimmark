import { docsEqual, emptyDoc, mergeDocs, type GlimmarkDoc } from "@glimmark/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { clock } from "./clock";
import type { Storage } from "./storage";

/**
 * Loads one document's highlights from local storage and saves every change back.
 * `update` takes a pure function, so each edit is a new immutable document. When saving fails
 * (for example the device is full) `saveError` is set, the edits stay in memory, and `flush`
 * tries again.
 */
export function useGlimmarkDoc(storage: Storage, fingerprint: string, title?: string) {
  const [doc, setDoc] = useState<GlimmarkDoc>();
  const [saveError, setSaveError] = useState<unknown>();
  const latest = useRef<GlimmarkDoc | undefined>(undefined);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (dirty.current && latest.current) {
      dirty.current = false;
      storage.putDoc(latest.current).then(
        () => setSaveError(undefined),
        (error: unknown) => {
          // Keep the change marked unsaved so the next flush (or the retry button) tries again.
          dirty.current = true;
          setSaveError(error ?? new Error("save failed"));
        },
      );
    }
  }, [storage]);

  useEffect(() => {
    let live = true;
    void storage.getDoc(fingerprint).then((stored) => {
      if (!live) return;
      const loaded = stored ?? emptyDoc(fingerprint, title);
      clock.observeDoc(loaded);
      latest.current = loaded;
      setDoc(loaded);
    });
    return () => {
      live = false;
      flush();
    };
  }, [storage, fingerprint, title, flush]);

  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [flush]);

  const update = useCallback(
    (change: (doc: GlimmarkDoc) => GlimmarkDoc) => {
      const current = latest.current;
      if (!current) return;
      const next = change(current);
      if (next === current) return;
      latest.current = next;
      dirty.current = true;
      setDoc(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 250);
    },
    [flush],
  );

  /** Fold in a copy changed elsewhere (another device). Never loses edits made since. */
  const adopt = useCallback(
    (incoming: GlimmarkDoc) => {
      const current = latest.current;
      if (!current || incoming.fingerprint !== current.fingerprint) return;
      clock.observeDoc(incoming);
      const merged = mergeDocs(current, incoming);
      const changed = !docsEqual(merged, current);
      // `incoming` is what a sync just wrote to storage. If it lacks something we hold (an edit we
      // saved while that sync was running and it then overwrote), storage is behind even though
      // nothing changed on screen, so it must be saved again.
      const storageBehind = !docsEqual(merged, incoming);
      if (!changed && !storageBehind) return;
      if (changed) {
        latest.current = merged;
        setDoc(merged);
      }
      dirty.current = true;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 250);
    },
    [flush],
  );

  return { doc, update, adopt, flush, saveError };
}
