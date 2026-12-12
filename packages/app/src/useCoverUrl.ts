import { useEffect, useRef, useState } from "react";

/**
 * An object URL for a document's cover image, or undefined while there is none. `revision`
 * changes when a cover has just been made, so the lookup is tried again. A URL stays valid until
 * the card goes away, so a refreshed cover never flashes a broken image.
 */
export function useCoverUrl(
  id: string,
  load: (id: string) => Promise<Blob | undefined>,
  revision: number,
): string | undefined {
  const [found, setFound] = useState<{ id: string; url: string }>();
  const made = useRef<string[]>([]);

  useEffect(() => {
    let live = true;
    void load(id).then((blob) => {
      if (!live || !blob) return;
      const url = URL.createObjectURL(blob);
      made.current.push(url);
      setFound({ id, url });
    });
    return () => {
      live = false;
    };
  }, [id, load, revision]);

  useEffect(() => {
    const urls = made.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.length = 0;
    };
  }, []);

  return found?.id === id ? found.url : undefined;
}
