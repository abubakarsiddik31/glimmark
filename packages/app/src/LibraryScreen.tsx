import { BookOpen, FolderSync, Plus } from "lucide-react";
import type { LoadedPdf } from "@glimmark/viewer";

export interface LibraryItem {
  id: string;
  name: string;
  pdf: LoadedPdf;
  page: number;
  openedAt: number;
}

const COVERS = ["var(--hl-yellow)", "var(--hl-blue)", "var(--hl-pink)", "var(--hl-green)", "var(--hl-orange)"];

function coverFor(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COVERS[h % COVERS.length]!;
}

interface Props {
  items: LibraryItem[];
  folderName?: string;
  canPickFolder: boolean;
  onAdd(): void;
  onOpen(item: LibraryItem): void;
  onPickFolder(): void;
}

export function LibraryScreen({ items, folderName, canPickFolder, onAdd, onOpen, onPickFolder }: Props) {
  const latest = [...items].sort((a, b) => b.openedAt - a.openedAt);

  return (
    <div className="gm-library">
      <div className="gm-library-inner">
        <header className="gm-lib-head">
          <span className="gm-wordmark">Glimmark</span>
          <span className="gm-spacer" />
          {items.length > 0 && (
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
              <strong>{folderName ? folderName : "Sync folder"}</strong>
              <span>
                {folderName
                  ? "Highlights are saved in this folder."
                  : "Pick a folder in Google Drive and your highlights follow you between devices."}
              </span>
            </div>
            <button onClick={onPickFolder}>{folderName ? "Change" : "Choose folder"}</button>
          </section>
        )}

        {items.length === 0 ? (
          <div className="gm-empty">
            <BookOpen size={40} strokeWidth={1.5} aria-hidden="true" />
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
            <div className="gm-grid">
              {latest.map((item) => {
                const progress = Math.round((item.page / item.pdf.numPages) * 100);
                return (
                  <button
                    key={item.id}
                    className="gm-card"
                    onClick={() => onOpen(item)}
                    aria-label={`${item.name}, page ${item.page} of ${item.pdf.numPages}`}
                  >
                    <div className="gm-cover" style={{ ["--cover" as string]: coverFor(item.id) }}>
                      {item.name}
                    </div>
                    <div className="gm-card-body">
                      <span className="gm-card-title">{item.name}</span>
                      <div className="gm-progress" aria-hidden="true">
                        <span style={{ width: `${progress}%` }} />
                      </div>
                      <span className="gm-card-meta">
                        Page {item.page} of {item.pdf.numPages}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
