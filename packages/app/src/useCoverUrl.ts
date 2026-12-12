import { useEffect, useState } from "react";

/**
 * An object URL for a document's cover image, or undefined while there is none. `revision`
 * changes when a cover has just been made, so the lookup is tried again.
 */
export function useCoverUrl(
  id: string,
  load: (id: string) => Promise<Blob | undefined>,
  revision: number,
): string | undefined {
  const [found, setFound] = useState<{ id: string; url: string }>();

  useEffect(() => {
    let url: string | undefined;
    let live = true;
    void load(id).then((blob) => {
      if (!live || !blob) return;
      url = URL.createObjectURL(blob);
      setFound({ id, url });
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, load, revision]);

  return found?.id === id ? found.url : undefined;
}
