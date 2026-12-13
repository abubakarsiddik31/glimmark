import { useSyncExternalStore } from "react";
import type { CatalogEntry } from "@glimmark/core";
import type { SyncManager, SyncStatus, UploadState } from "./SyncManager";

export function useSyncStatus(manager: SyncManager): SyncStatus {
  return useSyncExternalStore(manager.subscribe, manager.getStatus);
}

/** Every document any synced device has. */
export function useShelf(manager: SyncManager): ReadonlyMap<string, CatalogEntry> {
  return useSyncExternalStore(manager.subscribeShelf, manager.getShelf);
}

/** Copies of this device's PDFs in the folder, and uploads under way. */
export function useUploads(manager: SyncManager): UploadState {
  return useSyncExternalStore(manager.subscribeUploads, manager.getUploads);
}

/** "just now", "2 min ago", "3 h ago". */
export function timeAgo(then: number, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/** Short text for the reader's status chip and the library card. */
export function describeStatus(status: SyncStatus, folderName?: string): string {
  switch (status.kind) {
    case "off":
      return "Saved on this device";
    case "needs-permission":
      return "Reconnect folder";
    case "syncing":
      return "Syncing…";
    case "error":
      return status.message;
    case "idle":
      return status.lastSynced
        ? `Synced ${timeAgo(status.lastSynced)}`
        : `Folder: ${folderName ?? "connected"}`;
  }
}
