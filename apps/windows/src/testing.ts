import type { Native } from "./native";

type Handler = (args: Record<string, unknown> | undefined) => unknown;

/** A stand-in for the Tauri side: records every call and answers from `handlers`. */
export function fakeNative(handlers: Record<string, Handler> = {}) {
  const calls: {
    command: string;
    args?: Record<string, unknown>;
    headers?: Record<string, string>;
  }[] = [];
  const listeners = new Map<string, Set<() => void>>();

  const native: Native = {
    async invoke<T>(command: string, args?: Record<string, unknown>) {
      calls.push({ command, args });
      const handler = handlers[command];
      if (!handler) throw new Error(`no handler for ${command}`);
      return (await handler(args)) as T;
    },
    async invokeBytes<T>(command: string, bytes: Uint8Array, headers: Record<string, string>) {
      calls.push({ command, args: { bytes }, headers });
      const handler = handlers[command];
      if (!handler) throw new Error(`no handler for ${command}`);
      return (await handler({ bytes, ...headers })) as T;
    },
    async listen(event, handler) {
      const set = listeners.get(event) ?? new Set();
      set.add(handler);
      listeners.set(event, set);
      return () => set.delete(handler);
    },
  };

  return {
    native,
    calls,
    emit: (event: string) => listeners.get(event)?.forEach((handler) => handler()),
    listenerCount: (event: string) => listeners.get(event)?.size ?? 0,
  };
}
