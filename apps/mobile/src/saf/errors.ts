/** Codes the native plugin rejects with, plus the ones raised on this side. */
export type SafErrorCode =
  "PERMISSION_DENIED" | "NOT_FOUND" | "UNAVAILABLE" | "IO" | "INVALID_NAME" | "UNKNOWN";

const CODES: readonly string[] = [
  "PERMISSION_DENIED",
  "NOT_FOUND",
  "UNAVAILABLE",
  "IO",
  "INVALID_NAME",
];

export class SafError extends Error {
  constructor(
    readonly code: SafErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "SafError";
  }
}

/** Whatever the bridge rejected with, as a `SafError` with a known code. */
export function toSafError(error: unknown): SafError {
  if (error instanceof SafError) return error;
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  const text = typeof message === "string" && message ? message : "The folder could not be used.";
  const known =
    typeof code === "string" && CODES.includes(code) ? (code as SafErrorCode) : "UNKNOWN";
  return new SafError(known, text, { cause: error });
}
