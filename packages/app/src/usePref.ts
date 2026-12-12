import { useCallback, useState } from "react";

/** A remembered value, or `initial` when there is none or storage is unavailable. */
export function readPref<T>(key: string, initial: T): T {
  try {
    const raw = localStorage.getItem(`glimmark:${key}`);
    return raw === null ? initial : (JSON.parse(raw) as T);
  } catch {
    return initial;
  }
}

export function writePref<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`glimmark:${key}`, JSON.stringify(value));
  } catch {
    /* storage may be unavailable (private mode); the setting just won't persist */
  }
}

/** State remembered between visits, stored as JSON under a `glimmark:` key. */
export function usePref<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readPref(key, initial));

  const set = useCallback(
    (next: T) => {
      setValue(next);
      writePref(key, next);
    },
    [key],
  );

  return [value, set];
}
