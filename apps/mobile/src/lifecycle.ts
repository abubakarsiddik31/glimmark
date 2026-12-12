import type { AppPlugin } from "@capacitor/app";
import type { NetworkPlugin } from "@capacitor/network";

interface LifecycleDeps {
  app: Pick<AppPlugin, "addListener">;
  network: Pick<NetworkPlugin, "addListener">;
  /** Where the events are dispatched. */
  target?: Pick<EventTarget, "dispatchEvent">;
}

/**
 * Turns Android events into the browser events the shared app already syncs on: coming back to the
 * app (`focus`) and getting a connection (`online`). The WebView raises them too, but not reliably
 * after the activity was paused or the connection changed while it was suspended, and the shared
 * app throttles them, so a second event is harmless. Returns a function that stops listening.
 */
export function bridgeLifecycleEvents({
  app,
  network,
  target = window,
}: LifecycleDeps): () => void {
  const handles = [
    app.addListener("appStateChange", ({ isActive }) => {
      if (isActive) target.dispatchEvent(new Event("focus"));
    }),
    network.addListener("networkStatusChange", ({ connected }) => {
      if (connected) target.dispatchEvent(new Event("online"));
    }),
  ];
  return () => {
    for (const handle of handles) void handle.then((h) => h.remove()).catch(() => undefined);
  };
}
