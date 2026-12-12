import { docsEqual, emptyDoc, mergeDocs, pruneTombstones } from "./merge";
import type { GlimmarkDoc } from "./types";

/** Where documents are kept on this device. Implemented with IndexedDB in the apps. */
export interface LocalStore {
  get(fingerprint: string): Promise<GlimmarkDoc | undefined>;
  put(doc: GlimmarkDoc): Promise<void>;
  list(): Promise<string[]>;
}

/** Where documents are kept remotely. Implemented by `DriveRemoteStore`. */
export interface RemoteStore {
  get(fingerprint: string): Promise<GlimmarkDoc | undefined>;
  put(doc: GlimmarkDoc): Promise<void>;
}

/** Deleted marks are forgotten after this long. A device offline for longer could bring one back. */
export const TOMBSTONE_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export type SyncResult = "unchanged" | "pulled" | "pushed" | "merged";

/**
 * Reconcile one document. Safe to call at any time, any number of times.
 *
 * Drive has no compare-and-swap, so a concurrent push from another device can overwrite ours.
 * That is fine: our changes stay in the local store and the next call notices the remote lacks
 * them and pushes again, so devices converge.
 */
export async function syncDocument(
  fingerprint: string,
  local: LocalStore,
  remote: RemoteStore,
  now: number = Date.now(),
): Promise<{ doc: GlimmarkDoc; result: SyncResult }> {
  const [storedLocal, storedRemote] = await Promise.all([
    local.get(fingerprint),
    remote.get(fingerprint),
  ]);
  // Old tombstones are dropped on both sides before comparing, so a stale file from a device that
  // never syncs again doesn't make everyone rewrite theirs on every sync.
  const localDoc = storedLocal && pruneTombstones(storedLocal, now, TOMBSTONE_MAX_AGE_MS);
  const remoteDoc = storedRemote && pruneTombstones(storedRemote, now, TOMBSTONE_MAX_AGE_MS);

  if (!localDoc && !remoteDoc) {
    return { doc: emptyDoc(fingerprint), result: "unchanged" };
  }

  const merged = localDoc && remoteDoc ? mergeDocs(localDoc, remoteDoc) : (localDoc ?? remoteDoc)!;

  const localChanged = !storedLocal || !docsEqual(merged, storedLocal);
  const remoteChanged = !remoteDoc || !docsEqual(merged, remoteDoc);

  if (localChanged) await local.put(merged);
  if (remoteChanged) await remote.put(merged);

  const result: SyncResult =
    localChanged && remoteChanged
      ? "merged"
      : remoteChanged
        ? "pushed"
        : localChanged
          ? "pulled"
          : "unchanged";
  return { doc: merged, result };
}

/** Sync every document known locally. Errors are collected so one bad document does not block the rest. */
export async function syncAll(
  local: LocalStore,
  remote: RemoteStore,
): Promise<{ synced: number; errors: { fingerprint: string; error: unknown }[] }> {
  const errors: { fingerprint: string; error: unknown }[] = [];
  let synced = 0;
  for (const fingerprint of await local.list()) {
    try {
      await syncDocument(fingerprint, local, remote);
      synced++;
    } catch (error) {
      errors.push({ fingerprint, error });
    }
  }
  return { synced, errors };
}
