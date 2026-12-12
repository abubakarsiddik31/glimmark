import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/**
 * The few things the web side asks of the Tauri shell. Everything else in this app goes through
 * this interface, so tests can stand in for the native side with a plain object.
 */
export interface Native {
  /** Call a command in `src-tauri/src` with JSON arguments. */
  invoke<T>(command: string, args?: Record<string, unknown>): Promise<T>;
  /** Call a command with a raw binary body (a PDF) and headers for the small details. */
  invokeBytes<T>(command: string, bytes: Uint8Array, headers: Record<string, string>): Promise<T>;
  /** Listen to an event from the shell. Resolves to a function that stops listening. */
  listen(event: string, handler: () => void): Promise<() => void>;
}

export const tauriNative: Native = {
  invoke: (command, args) => invoke(command, args),
  invokeBytes: (command, bytes, headers) => invoke(command, bytes, { headers }),
  listen: (event, handler) => listen(event, () => handler()),
};

/** An error answered by a command: a short `code` plus a message for the logs. */
export interface CommandError {
  code: string;
  message: string;
}

export function isCommandError(value: unknown): value is CommandError {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as CommandError).code === "string" &&
    typeof (value as CommandError).message === "string"
  );
}

/**
 * Turn what a command threw into an `Error` whose `name` the shared sync engine understands:
 * `NotFoundError` (the sync folder cannot be found) and `QuotaExceededError` (the sync folder is
 * full). Anything else becomes a plain error, shown as "Can't reach the sync folder".
 */
export function toError(thrown: unknown): Error {
  if (thrown instanceof Error) return thrown;
  if (!isCommandError(thrown)) return new Error(String(thrown));
  const error = new Error(thrown.message);
  if (thrown.code === "not-found" || thrown.code === "no-folder") error.name = "NotFoundError";
  else if (thrown.code === "full") error.name = "QuotaExceededError";
  return error;
}
