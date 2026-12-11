import { loadPdf, type LoadedPdf } from "@glimmark/viewer";
import { useCallback, useEffect, useRef, useState } from "react";
import { LibraryScreen } from "./LibraryScreen";
import { ReaderScreen } from "./ReaderScreen";
import type { PlatformAdapter } from "./platform";
import { openStorage, type LibraryEntry, type Storage } from "./storage";
import "./styles.css";

interface Session {
  storage: Storage;
  deviceId: string;
}

export function GlimmarkApp({ platform }: { platform: PlatformAdapter }) {
  const [session, setSession] = useState<Session>();
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [reading, setReading] = useState<{ entry: LibraryEntry; pdf: LoadedPdf }>();
  const [folderName, setFolderName] = useState<string>();
  const [error, setError] = useState<string>();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    void (async () => {
      const storage = await openStorage();
      const [deviceId, list] = await Promise.all([storage.deviceId(), storage.listLibrary()]);
      setSession({ storage, deviceId });
      setEntries(list);
    })();
  }, []);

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
    try {
      const picked = await platform.pickSyncFolder?.();
      if (picked) setFolderName(picked.name);
    } catch {
      setError("Couldn't open that folder. Check that Glimmark can write to it.");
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
          deviceId={session.deviceId}
          entry={reading.entry}
          pdf={reading.pdf}
          folderName={folderName}
          onBack={() => setReading(undefined)}
          onPage={savePage}
        />
      ) : (
        <LibraryScreen
          entries={entries}
          folderName={folderName}
          canPickFolder={!!platform.pickSyncFolder}
          onAdd={add}
          onOpen={(e) => void openEntry(e)}
          onRemove={(e) => void remove(e)}
          onPickFolder={pickFolder}
        />
      )}
    </div>
  );
}
