import { FolderSync, Plus, RefreshCw, Trash2 } from "lucide-react";
import { BrandMark } from "./BrandMark";
import type { LibraryEntry } from "./storage";
import type { SyncStatus } from "./sync/SyncManager";
import { describeStatus } from "./sync/useSyncStatus";

const COVERS = [
  "var(--hl-yellow)",
  "var(--hl-blue)",
  "var(--hl-pink)",
  "var(--hl-green)",
  "var(--hl-orange)",
];

function coverFor(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COVERS[h % COVERS.length]!;
}

interface Props {
  entries: LibraryEntry[];
  folderName?: string;
  status: SyncStatus;
  canPickFolder: boolean;
  onAdd(): void;
  onOpen(entry: LibraryEntry): void;
  onRemove(entry: LibraryEntry): void;
  onPickFolder(): void;
  onReconnect(): void;
  onSyncNow(): void;
}

export function LibraryScreen({
  entries,
  folderName,
  status,
  canPickFolder,
  onAdd,
  onOpen,
  onRemove,
  onPickFolder,
  onReconnect,
  onSyncNow,
}: Props) {
  const latest = [...entries].sort((a, b) => b.openedAt - a.openedAt);

  return (
    <div className="gm-library">
      <div className="gm-library-inner">
        <header className="gm-lib-head">
          <span className="gm-wordmark">
            <BrandMark size={28} />
            Glimmark
          </span>
          <span className="gm-spacer" />
          {entries.length > 0 && (
            <button className="gm-primary" onClick={onAdd}>
              <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
              Add PDF
            </button>
          )}
        </header>

        {canPickFolder && (
          <section className="gm-folder" aria-label="Sync folder">
            <FolderSync size={22} strokeWidth={1.75} aria-hidden="true" />
            <div className="gm-folder-text">
              <strong>
                {status.kind === "needs-permission"
                  ? `Reconnect ${folderName}`
                  : folderName || "Sync folder"}
              </strong>
              <span data-tone={status.kind === "error" ? "warn" : undefined}>
                {!folderName
                  ? "Pick a folder in Google Drive and your highlights follow you between devices."
                  : status.kind === "needs-permission"
                    ? "Allow access to keep syncing."
                    : describeStatus(status, folderName)}
              </span>
            </div>
            {status.kind === "needs-permission" ? (
              <button className="gm-primary" onClick={onReconnect}>
                Reconnect
              </button>
            ) : (
              <>
                {folderName && (
                  <button onClick={onSyncNow} disabled={status.kind === "syncing"}>
                    <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" />
                    Sync now
                  </button>
                )}
                <button onClick={onPickFolder}>{folderName ? "Change" : "Choose folder"}</button>
              </>
            )}
          </section>
        )}

        {entries.length === 0 ? (
          <div className="gm-empty">
            <BrandMark size={72} />
            <h1>Start your library</h1>
            <p>Add a PDF from this device. Select text to highlight it.</p>
            <div className="gm-actions">
              <button className="gm-primary" onClick={onAdd}>
                <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
                Add PDF
              </button>
            </div>
          </div>
        ) : (
          <section aria-label="Library">
            <h2 className="gm-section-title">Recent</h2>
            <ul className="gm-grid">
              {latest.map((entry) => {
                const progress = Math.round((entry.page / entry.numPages) * 100);
                return (
                  <li key={entry.id} className="gm-card">
                    <button
                      className="gm-card-open"
                      onClick={() => onOpen(entry)}
                      aria-label={`${entry.name}, page ${entry.page} of ${entry.numPages}`}
                    >
                      <div
                        className="gm-cover"
                        style={{ ["--cover" as string]: coverFor(entry.id) }}
                      >
                        {entry.name}
                      </div>
                      <div className="gm-card-body">
                        <span className="gm-card-title">{entry.name}</span>
                        <div className="gm-progress" aria-hidden="true">
                          <span style={{ width: `${progress}%` }} />
                        </div>
                        <span className="gm-card-meta">
                          Page {entry.page} of {entry.numPages}
                        </span>
                      </div>
                    </button>
                    <button
                      className="gm-card-remove gm-ghost"
                      onClick={() => onRemove(entry)}
                      aria-label={`Remove ${entry.name} from library`}
                    >
                      <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
