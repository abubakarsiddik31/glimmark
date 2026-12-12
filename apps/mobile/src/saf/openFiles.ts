import type { PickedPdf, PlatformAdapter } from "@glimmark/app";
import type { GlimmarkSafPlugin, NativePdf } from "./api";

type OpenFilesPlugin = Pick<GlimmarkSafPlugin, "addListener">;
type Handler = Parameters<NonNullable<PlatformAdapter["onOpenFiles"]>>[0];

/**
 * Delivers "Open with Glimmark" files to the shared app.
 *
 * The native plugin keeps events that arrive before anyone listens (a cold start from a file
 * manager), but it hands them to the first listener only. This hub is that one listener: it holds
 * files until the app subscribes and passes them on, so the app can subscribe, leave and come back
 * (React effects do) without losing a file.
 */
export function createOpenFilesHub(
  plugin: OpenFilesPlugin,
  convert: (files: NativePdf[]) => PickedPdf[],
): NonNullable<PlatformAdapter["onOpenFiles"]> {
  let handler: Handler | undefined;
  let waiting: PickedPdf[] = [];

  const deliver = (files: PickedPdf[]) => {
    if (files.length === 0) return;
    if (handler) handler(files);
    else waiting.push(...files);
  };

  void plugin
    .addListener("openFiles", (event) => deliver(convert(event.files)))
    .catch(() => undefined);

  return (next) => {
    handler = next;
    if (waiting.length > 0) {
      const files = waiting;
      waiting = [];
      next(files);
    }
    return () => {
      if (handler === next) handler = undefined;
    };
  };
}
