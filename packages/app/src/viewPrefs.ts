import { normalizeRotation, type Rotation } from "@glimmark/core";
import type { Layout, ZoomSetting } from "@glimmark/viewer";
import { useCallback, useState } from "react";
import { readPref, writePref } from "./usePref";

/** How one document is shown. Remembered per document, and the last choice seeds new ones. */
export interface ViewPrefs {
  zoom: ZoomSetting;
  layout: Layout;
  cover: boolean;
  rotation: Rotation;
}

export const viewKey = (fingerprint: string) => `view:${fingerprint}`;

const isZoom = (z: unknown): z is ZoomSetting => {
  const v = z as { mode?: string; scale?: number } | null;
  if (!v) return false;
  if (v.mode === "fit-width" || v.mode === "fit-page") return true;
  return v.mode === "custom" && typeof v.scale === "number" && v.scale > 0 && v.scale <= 10;
};

/** Whatever was stored, repaired field by field so a bad value can't break the reader. */
export function sanitizeView(
  raw: Partial<ViewPrefs> | null | undefined,
  fallback: ViewPrefs,
): ViewPrefs {
  const v = raw ?? {};
  return {
    zoom: isZoom(v.zoom) ? v.zoom : fallback.zoom,
    layout: v.layout === "single" || v.layout === "two" ? v.layout : fallback.layout,
    cover: typeof v.cover === "boolean" ? v.cover : fallback.cover,
    rotation: typeof v.rotation === "number" ? normalizeRotation(v.rotation) : fallback.rotation,
  };
}

/** The view a document that was never opened here starts with: what was used last. */
export function lastUsedView(): ViewPrefs {
  const base: ViewPrefs = {
    zoom: { mode: "fit-width" },
    layout: "single",
    cover: false,
    rotation: 0,
  };
  return {
    ...base,
    zoom: sanitizeView({ zoom: readPref("zoom", base.zoom) }, base).zoom,
    layout: sanitizeView({ layout: readPref("layout", base.layout) }, base).layout,
    cover: sanitizeView({ cover: readPref("cover", base.cover) }, base).cover,
  };
}

/** Zoom, page layout and rotation of one document, kept between visits. */
export function useViewPrefs(
  fingerprint: string,
): [ViewPrefs, (change: Partial<ViewPrefs>) => void] {
  const [view, setView] = useState<ViewPrefs>(() => {
    const seed = lastUsedView();
    return sanitizeView(readPref<Partial<ViewPrefs> | null>(viewKey(fingerprint), null), seed);
  });

  const update = useCallback(
    (change: Partial<ViewPrefs>) => {
      setView((current) => {
        const next = { ...current, ...change };
        writePref(viewKey(fingerprint), next);
        // New documents start the way the last one was shown (rotation is specific to a file).
        writePref("zoom", next.zoom);
        writePref("layout", next.layout);
        writePref("cover", next.cover);
        return next;
      });
    },
    [fingerprint],
  );

  return [view, update];
}
