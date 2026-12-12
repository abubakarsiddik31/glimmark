import type { PluginListenerHandle } from "@capacitor/core";
import { describe, expect, it, vi } from "vitest";
import { bridgeLifecycleEvents } from "./lifecycle";

function setup() {
  const listeners = new Map<string, (event: never) => void>();
  const removed: string[] = [];
  const addListener = (name: string) => (_event: string, fn: (event: never) => void) => {
    listeners.set(name, fn);
    return Promise.resolve({
      remove: async () => void removed.push(name),
    } as PluginListenerHandle);
  };
  const target = new EventTarget();
  const seen: string[] = [];
  for (const type of ["focus", "online"]) target.addEventListener(type, () => seen.push(type));
  const stop = bridgeLifecycleEvents({
    app: { addListener: addListener("app") } as never,
    network: { addListener: addListener("network") } as never,
    target,
  });
  const fire = (name: string, event: unknown) => listeners.get(name)!(event as never);
  return { fire, seen, stop, removed };
}

describe("bridgeLifecycleEvents", () => {
  it("syncs on resume: becoming active raises focus, going to the background does not", () => {
    const { fire, seen } = setup();
    fire("app", { isActive: false });
    expect(seen).toEqual([]);
    fire("app", { isActive: true });
    expect(seen).toEqual(["focus"]);
  });

  it("syncs when a connection comes back, not when it goes", () => {
    const { fire, seen } = setup();
    fire("network", { connected: false, connectionType: "none" });
    expect(seen).toEqual([]);
    fire("network", { connected: true, connectionType: "wifi" });
    expect(seen).toEqual(["online"]);
  });

  it("stops listening when asked", async () => {
    const { stop, removed } = setup();
    stop();
    await vi.waitFor(() => expect(removed.sort()).toEqual(["app", "network"]));
  });
});
