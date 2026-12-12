import type { LoadedPdf, PdfLoadError } from "@glimmark/viewer";

type Loader = (data: Uint8Array, options: { password?: string }) => Promise<LoadedPdf>;

/** Asks the reader for a password. Resolves undefined when they give up. */
export type AskPassword = (retry: boolean) => Promise<string | undefined>;

/**
 * Opens a PDF, asking for a password as many times as it takes. Resolves undefined when the reader
 * cancels the prompt; any other failure is thrown as the `PdfLoadError` it is.
 */
export async function loadWithPassword(
  data: Uint8Array,
  load: Loader,
  ask: AskPassword,
): Promise<LoadedPdf | undefined> {
  let password: string | undefined;
  for (;;) {
    try {
      return await load(data, { password });
    } catch (error) {
      const kind = (error as PdfLoadError | undefined)?.kind;
      if (kind !== "password" && kind !== "wrong-password") throw error;
      password = await ask(kind === "wrong-password");
      if (password === undefined) return undefined;
    }
  }
}
