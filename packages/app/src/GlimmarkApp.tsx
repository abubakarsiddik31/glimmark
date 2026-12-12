import { loadPdf, type LoadedPdf } from "@glimmark/viewer";
import { useCallback, useEffect, useRef, useState } from "react";
import { LibraryScreen } from "./LibraryScreen";
import { ReaderScreen } from "./ReaderScreen";
import type { PlatformAdapter, SyncFolder } from "./platform";
import { openStorage, type LibraryEntry, type Storage } from "./storage";
import { SyncManager } from "./sync/SyncManager";
import { useSyncStatus } from "./sync/useSyncStatus";
import "./styles.css";

interface Session {
  storage: Storage;
  deviceId: string;
  manager: SyncManager;
}

const BACKGROUND_SYNC_MS = 2 * 60 * 1000;
const MIN_TRIGGER_GAP_MS = 5000;

/** Stand-in so the status hook can be called before the session exists. */
const NO_MANAGER = new SyncManager(
  { get: async () => undefined, put: async () => undefined, list: async () => [] },
  "none",
);

export function GlimmarkApp({ platform }: { platform: PlatformAdapter }) {
  const [session, setSession] = useState<Session>();
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [reading, setReading] = useState<{ entry: LibraryEntry; pdf: LoadedPdf }>();
  const [folder, setFolder] = useState<SyncFolder>();
  const [error, setError] = useState<string>();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    void (async () => {
      const storage = await openStorage();
      const [deviceId, list] = await Promise.all([storage.deviceId(), storage.listLibrary()]);
      const manager = new SyncManager(
        {
          get: (fp) => storage.getDoc(fp),
          put: (doc) => storage.putDoc(doc),
          list: () => storage.listDocs(),
        },
        deviceId,
      );
      setSession({ storage, deviceId, manager });
      setEntries(list);

      // Pick up the folder chosen last time.
      const saved = await platform.restoreSyncFolder?.();
      if (!saved) return;
      setFolder(saved);
      if ((await saved.state()) === "ready") {
        manager.setFolder(saved.folder);
        void manager.syncAll();
      } else {
        manager.setFolder(undefined, true);
      }
    })();
  }, [platform]);

  // Keep syncing in the background while the app is open.
  const manager = session?.manager;
  const status = useSyncStatus(manager ?? NO_MANAGER);
  const syncing = status.kind === "idle" || status.kind === "syncing" || status.kind === "error";
  useEffect(() => {
    if (!manager || !syncing) return;
    let last = Date.now();
    const trigger = () => {
      if (document.visibilityState === "hidden" || Date.now() - last < MIN_TRIGGER_GAP_MS) return;
      last = Date.now();
      void manager.syncAll();
    };
    const interval = setInterval(trigger, BACKGROUND_SYNC_MS);
    document.addEventListener("visibilitychange", trigger);
    window.addEventListener("focus", trigger);
    window.addEventListener("online", trigger);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", trigger);
      window.removeEventListener("focus", trigger);
      window.removeEventListener("online", trigger);
    };
  }, [manager, syncing]);

  const openEntry = useCallback(
    async (entry: LibraryEntry, pdf?: LoadedPdf) => {
      if (!session) return;
      try {
        let loaded = pdf;
        if (!loaded) {
          const data = await session.storage.getPdf(entry.id);
          if (!data) throw new Error("File missing");
          loaded = await loadPdf(data);
        }
        const opened = { ...entry, openedAt: Date.now() };
        await session.storage.putEntry(opened);
        setEntries((all) => all.map((e) => (e.id === opened.id ? opened : e)));
        setReading({ entry: opened, pdf: loaded });
        setError(undefined);
      } catch {
        setError("Couldn't open that PDF. Try adding it again.");
      }
    },
    [session],
  );

  async function add() {
    if (!session) return;
    try {
      const picked = await platform.pickPdf();
      if (!picked) return;
      const pdf = await loadPdf(picked.data);
      const existing = entries.find((e) => e.id === pdf.fingerprint);
      if (existing) return void openEntry(existing, pdf);

      const entry: LibraryEntry = {
        id: pdf.fingerprint,
        name: pdf.title ?? picked.name.replace(/\.pdf$/i, ""),
        numPages: pdf.numPages,
        page: 1,
        openedAt: Date.now(),
      };
      await session.storage.putPdf(entry.id, picked.data);
      await session.storage.putEntry(entry);
      setEntries((all) => [...all, entry]);
      void openEntry(entry, pdf);
    } catch (e) {
      setError(`Couldn't open that PDF. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }

  async function remove(entry: LibraryEntry) {
    await session?.storage.removeEntry(entry.id);
    setEntries((all) => all.filter((e) => e.id !== entry.id));
  }

  async function pickFolder() {
    if (!session) return;
    try {
      const picked = await platform.pickSyncFolder?.();
      if (!picked) return;
      setFolder(picked);
      session.manager.setFolder(picked.folder);
      void session.manager.syncAll();
      setError(undefined);
    } catch {
      setError("Couldn't open that folder. Check that Glimmark can write to it.");
    }
  }

  async function reconnect() {
    if (!session || !folder) return;
    if (await folder.requestAccess()) {
      session.manager.setFolder(folder.folder);
      void session.manager.syncAll();
    }
  }

  const savePage = useCallback(
    (page: number) => {
      if (!session || !reading) return;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        const next = { ...reading.entry, page };
        void session.storage.putEntry(next);
        setEntries((all) => all.map((e) => (e.id === next.id ? next : e)));
      }, 400);
    },
    [session, reading],
  );

  if (!session) return <div className="gm-app" aria-busy="true" />;

  return (
    <div className="gm-app">
      {error && (
        <p role="alert" className="gm-chip" data-tone="warn" style={{ margin: 12 }}>
          {error}
        </p>
      )}
      {reading ? (
        <ReaderScreen
          key={reading.entry.id}
          storage={session.storage}
          manager={session.manager}
          deviceId={session.deviceId}
          entry={reading.entry}
          pdf={reading.pdf}
          folderName={folder?.name}
          createOcrEngine={platform.createOcrEngine}
          onBack={() => setReading(undefined)}
          onPage={savePage}
        />
      ) : (
        <LibraryScreen
          entries={entries}
          folderName={folder?.name}
          status={status}
          canPickFolder={!!platform.pickSyncFolder}
          onAdd={add}
          onOpen={(e) => void openEntry(e)}
          onRemove={(e) => void remove(e)}
          onPickFolder={pickFolder}
          onReconnect={reconnect}
          onSyncNow={() => void session.manager.syncAll()}
        />
      )}
    </div>
  );
}
