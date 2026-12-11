import { useState } from "react";
import { loadPdf } from "@glimmark/viewer";
import { LibraryScreen, type LibraryItem } from "./LibraryScreen";
import { ReaderScreen } from "./ReaderScreen";
import type { PlatformAdapter } from "./platform";
import "./styles.css";

export function GlimmarkApp({ platform }: { platform: PlatformAdapter }) {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [openId, setOpenId] = useState<string>();
  const [folderName, setFolderName] = useState<string>();
  const [error, setError] = useState<string>();

  const open = items.find((i) => i.id === openId);

  async function add() {
    try {
      const picked = await platform.pickPdf();
      if (!picked) return;
      const pdf = await loadPdf(picked.data);
      const existing = items.find((i) => i.pdf.fingerprint === pdf.fingerprint);
      if (existing) {
        setItems((all) => all.map((i) => (i.id === existing.id ? { ...i, openedAt: Date.now() } : i)));
        setOpenId(existing.id);
      } else {
        const item: LibraryItem = {
          id: pdf.fingerprint,
          name: pdf.title ?? picked.name.replace(/\.pdf$/i, ""),
          pdf,
          page: 1,
          openedAt: Date.now(),
        };
        setItems((all) => [...all, item]);
        setOpenId(item.id);
      }
      setError(undefined);
    } catch (e) {
      setError(`Couldn't open that PDF. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }

  async function pickFolder() {
    try {
      const picked = await platform.pickSyncFolder?.();
      if (picked) setFolderName(picked.name);
    } catch {
      setError("Couldn't open that folder. Check that Glimmark can write to it.");
    }
  }

  return (
    <div className="gm-app">
      {error && (
        <p role="alert" className="gm-chip" data-tone="warn" style={{ margin: 12 }}>
          {error}
        </p>
      )}
      {open ? (
        <ReaderScreen
          item={open}
          folderName={folderName}
          onBack={() => setOpenId(undefined)}
          onPage={(page) => setItems((all) => all.map((i) => (i.id === open.id ? { ...i, page } : i)))}
        />
      ) : (
        <LibraryScreen
          items={items}
          folderName={folderName}
          canPickFolder={!!platform.pickSyncFolder}
          onAdd={add}
          onOpen={(i) => setOpenId(i.id)}
          onPickFolder={pickFolder}
        />
      )}
    </div>
  );
}
