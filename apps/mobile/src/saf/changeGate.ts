export interface ChangeGateOptions {
  /** Called when a change should make the app sync. */
  onChange: () => void;
  /** Milliseconds since the app last used the folder itself (listed, read or wrote). */
  sinceActivity: () => number;
  /** Changes this soon after our own use of the folder are our own echo. Default 5 s. */
  quietMs?: number;
  /** Wait this long after the last change, so a burst of files makes one sync. Default 2 s. */
  debounceMs?: number;
  /** Never sync more often than this because of changes. Default 20 s. */
  minGapMs?: number;
}

/**
 * Turns the provider's "something changed" signals into syncs without feeding back on itself.
 *
 * Some providers (Google Drive's among them) announce a change after a plain listing, and a sync
 * lists the folder; reacting to every announcement would sync forever. So a change that arrives
 * right after the app's own use of the folder is ignored, bursts are merged, and there is a
 * minimum time between syncs this causes. A change another device made still gets through: it
 * arrives when the app has been idle. Periodic and resume syncs in the shared app are unaffected.
 */
export function createChangeGate(options: ChangeGateOptions) {
  const quiet = options.quietMs ?? 5000;
  const debounce = options.debounceMs ?? 2000;
  const minGap = options.minGapMs ?? 20_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastFired = Number.NEGATIVE_INFINITY;

  const fire = () => {
    timer = undefined;
    lastFired = Date.now();
    options.onChange();
  };

  return {
    /** A change announced by the provider. */
    changed(): void {
      if (options.sinceActivity() < quiet) return;
      if (timer) clearTimeout(timer);
      const wait = Math.max(debounce, lastFired + minGap - Date.now());
      timer = setTimeout(fire, wait);
    },
    /** Stops anything waiting. */
    cancel(): void {
      if (timer) clearTimeout(timer);
      timer = undefined;
    },
  };
}
