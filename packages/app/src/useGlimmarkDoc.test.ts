import { addAnnotation, emptyDoc, type GlimmarkDoc } from "@glimmark/core";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Storage } from "./storage";
import { useGlimmarkDoc } from "./useGlimmarkDoc";

/** Only the parts of Storage that the hook touches. */
function fakeStorage(putDoc: (doc: GlimmarkDoc) => Promise<void>): Storage {
  return { getDoc: async () => undefined, putDoc } as unknown as Storage;
}

const mark = { id: "a", page: 1, rects: [], quote: "q", color: "yellow" };

describe("useGlimmarkDoc saving", () => {
  it("saves an edit once the debounce passes", async () => {
    const saved: GlimmarkDoc[] = [];
    const storage = fakeStorage(async (d) => void saved.push(d));
    const { result } = renderHook(() => useGlimmarkDoc(storage, "fp"));
    await waitFor(() => expect(result.current.doc).toBeDefined());

    act(() => result.current.update((d) => addAnnotation(d, mark, "pc", 1)));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(result.current.saveError).toBeUndefined();
  });

  it("reports a failed save, keeps the edit, and saves it on retry", async () => {
    const full = new DOMException("full", "QuotaExceededError");
    const putDoc = vi
      .fn<(doc: GlimmarkDoc) => Promise<void>>()
      .mockRejectedValueOnce(full)
      .mockResolvedValue(undefined);
    const storage = fakeStorage(putDoc);
    const { result } = renderHook(() => useGlimmarkDoc(storage, "fp"));
    await waitFor(() => expect(result.current.doc).toBeDefined());

    act(() => result.current.update((d) => addAnnotation(d, mark, "pc", 1)));
    await waitFor(() => expect(result.current.saveError).toBe(full));
    // The edit is still on screen.
    expect(Object.keys(result.current.doc!.annotations)).toEqual(["a"]);

    act(() => result.current.flush());
    await waitFor(() => expect(result.current.saveError).toBeUndefined());
    expect(putDoc).toHaveBeenCalledTimes(2);
    expect(putDoc.mock.calls[1]![0].annotations.a).toBeDefined();
  });

  it("starts from an empty document when none is stored", async () => {
    const storage = fakeStorage(async () => {});
    const { result } = renderHook(() => useGlimmarkDoc(storage, "fp", "Title"));
    await waitFor(() => expect(result.current.doc).toEqual(emptyDoc("fp", "Title")));
  });
});

describe("useGlimmarkDoc adopt", () => {
  it("saves again when a sync overwrote storage with a copy that lacks a saved edit", async () => {
    const saved: GlimmarkDoc[] = [];
    const storage = fakeStorage(async (d) => void saved.push(d));
    const { result } = renderHook(() => useGlimmarkDoc(storage, "fp"));
    await waitFor(() => expect(result.current.doc).toBeDefined());

    act(() => result.current.update((d) => addAnnotation(d, mark, "pc", 1)));
    await waitFor(() => expect(saved).toHaveLength(1));

    // A sync that started before the edit now reports the copy it stored, which lacks the edit.
    act(() => result.current.adopt(emptyDoc("fp")));
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1]!.annotations.a).toBeDefined();
    expect(Object.keys(result.current.doc!.annotations)).toEqual(["a"]);
  });

  it("does not save again when the incoming copy is already identical", async () => {
    const saved: GlimmarkDoc[] = [];
    const storage = fakeStorage(async (d) => void saved.push(d));
    const { result } = renderHook(() => useGlimmarkDoc(storage, "fp"));
    await waitFor(() => expect(result.current.doc).toBeDefined());

    act(() => result.current.update((d) => addAnnotation(d, mark, "pc", 1)));
    await waitFor(() => expect(saved).toHaveLength(1));
    act(() => result.current.adopt(saved[0]!));
    await new Promise((r) => setTimeout(r, 400));
    expect(saved).toHaveLength(1);
  });
});
