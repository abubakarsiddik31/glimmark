import { useCallback, useState } from "react";

/** State remembered between visits, stored as JSON under a `glimmark:` key. */
export function usePref<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`glimmark:${key}`);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });

  const set = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(`glimmark:${key}`, JSON.stringify(next));
      } catch {
        /* storage may be unavailable (private mode); the setting just won't persist */
      }
    },
    [key],
  );

  return [value, set];
}
