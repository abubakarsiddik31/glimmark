import { docsEqual, emptyDoc, mergeDocs, type GlimmarkDoc } from "@glimmark/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Storage } from "./storage";

/**
 * Loads one document's highlights from local storage and saves every change back.
 * `update` takes a pure function, so each edit is a new immutable document.
 */
export function useGlimmarkDoc(storage: Storage, fingerprint: string, title?: string) {
  const [doc, setDoc] = useState<GlimmarkDoc>();
  const latest = useRef<GlimmarkDoc | undefined>(undefined);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (dirty.current && latest.current) {
      dirty.current = false;
      void storage.putDoc(latest.current);
    }
  }, [storage]);

  useEffect(() => {
    let live = true;
    void storage.getDoc(fingerprint).then((stored) => {
      if (!live) return;
      const loaded = stored ?? emptyDoc(fingerprint, title);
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
      const merged = mergeDocs(current, incoming);
      if (docsEqual(merged, current)) return;
      latest.current = merged;
      dirty.current = true;
      setDoc(merged);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 250);
    },
    [flush],
  );

  return { doc, update, adopt, flush };
}
