import type { CatalogEntry } from "@glimmark/core";
import {
  Download,
  EllipsisVertical,
  FolderSync,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { colorToCss } from "@glimmark/core";
import { useEffect, useId, useMemo, useState } from "react";
import { BrandMark } from "./BrandMark";
import {
  SORT_LABELS,
  arrangeLibrary,
  libraryTags,
  progressOf,
  type HighlightHit,
  type SortKey,
} from "./libraryModel";
import type { LibraryEntry } from "./storage";
import type { SyncStatus, UploadState } from "./sync/SyncManager";
import { describeStatus } from "./sync/useSyncStatus";
import { MenuItem, Popover } from "./ui/Popover";
import { useCoverUrl } from "./useCoverUrl";
import { usePref } from "./usePref";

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

const SORTS = Object.keys(SORT_LABELS) as SortKey[];
const ICON = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;

interface Props {
  /** The documents to list. Ones just removed (and still undoable) are left out by the caller. */
  entries: LibraryEntry[];
  /** Highlights per document, by id (a document with none may be absent). Undefined while counting. */
  highlightCounts: ReadonlyMap<string, number> | undefined;
  loadCover(id: string): Promise<Blob | undefined>;
  /** Changes when a cover has just been made. */
  coverRevision: number;
  /** The document being opened right now. */
  opening?: string;
  folderName?: string;
  status: SyncStatus;
  canPickFolder: boolean;
  /** True in a browser that cannot pick folders (no File System Access API): show a note instead. */
  folderSyncUnsupported?: boolean;
  /** Documents other devices have that this one doesn't. */
  elsewhere: CatalogEntry[];
  /** True when a document on the shelf with a copy in the folder can be opened straight from it. */
  canFetchElsewhere?: boolean;
  /**
   * Whether PDFs are copied into the sync folder, for the setting on the sync card. Undefined when
   * the host's folder cannot hold them, which hides the setting.
   */
  copyPdfs?: boolean;
  onCopyPdfs?(on: boolean): void;
  /** Copies in the sync folder and uploads under way, while copying is on. */
  uploads?: UploadState;
  onOpenElsewhere(entry: CatalogEntry): void;
  onDismissElsewhere(entry: CatalogEntry): void;
  /** Highlights and notes matching a search, across every document. */
  findHighlights?(query: string): Promise<HighlightHit[]>;
  /** Downloads every document's highlights in one file. */
  onExportHighlights?(format: "md" | "csv" | "json"): void;
  /** Opens a document at a page (a search hit). */
  onOpenAt?(entry: LibraryEntry, at: { page: number; annotation: string }): void;
  onAdd(): void;
  onOpen(entry: LibraryEntry): void;
  onRename(entry: LibraryEntry): void;
  onEditTags?(entry: LibraryEntry): void;
  onRemove(entry: LibraryEntry): void;
  onPickFolder(): void;
  onReconnect(): void;
  onSyncNow(): void;
  /** Stops syncing with the folder. Everything stays on this device. */
  onStopSyncing?(): void;
}

const EXPORTS = [
  ["md", "All highlights as Markdown"],
  ["csv", "All highlights as CSV (spreadsheet)"],
  ["json", "All highlights as JSON"],
] as const;

export function LibraryScreen({
  entries,
  highlightCounts,
  loadCover,
  coverRevision,
  opening,
  folderName,
  status,
  canPickFolder,
  folderSyncUnsupported,
  elsewhere,
  canFetchElsewhere,
  copyPdfs,
  onCopyPdfs,
  uploads,
  onOpenElsewhere,
  onDismissElsewhere,
  findHighlights,
  onExportHighlights,
  onOpenAt,
  onAdd,
  onOpen,
  onRename,
  onEditTags,
  onRemove,
  onPickFolder,
  onReconnect,
  onSyncNow,
  onStopSyncing,
}: Props) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = usePref<SortKey>("librarySort", "recent");
  const searchId = useId();
  const sortId = useId();
  const tags = useMemo(() => libraryTags(entries), [entries]);
  const [tagPref, setTag] = usePref<string>("libraryTag", "");
  // A tag that no document has any more filters nothing.
  const tag = tags.some((t) => t.toLocaleLowerCase() === tagPref.toLocaleLowerCase())
    ? tagPref
    : "";
  const shown = useMemo(
    () => arrangeLibrary(entries, query, sort, tag || undefined),
    [entries, query, sort, tag],
  );
  const filtering = query.trim() !== "";
  const anyHighlights = !!highlightCounts && [...highlightCounts.values()].some((n) => n > 0);
  const [hits, setHits] = useState<{ query: string; found: HighlightHit[] }>();
  useEffect(() => {
    const q = query.trim();
    if (!q || !findHighlights) return;
    let live = true;
    // Wait for a pause in typing: every search reads every document's highlights.
    const timer = setTimeout(() => {
      void findHighlights(q)
        .then((found) => live && setHits({ query: q, found }))
        .catch(() => live && setHits({ query: q, found: [] }));
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, findHighlights]);
  const found = filtering && hits?.query === query.trim() ? hits.found : [];

  return (
    <main className="gm-library" aria-busy={opening !== undefined}>
      <div className="gm-library-inner">
        <header className="gm-lib-head">
          <span className="gm-wordmark">
            <BrandMark size={32} />
            Glimmark
          </span>
          <span className="gm-spacer" />
          {entries.length > 0 && (
            <button className="gm-primary" onClick={onAdd}>
              <Plus {...ICON} />
              Add PDF
            </button>
          )}
        </header>

        {canPickFolder && (
          <SyncCard
            folderName={folderName}
            status={status}
            copyPdfs={copyPdfs}
            onCopyPdfs={onCopyPdfs}
            uploads={uploads}
            onPickFolder={onPickFolder}
            onReconnect={onReconnect}
            onSyncNow={onSyncNow}
            onStopSyncing={onStopSyncing}
          />
        )}

        {!canPickFolder && folderSyncUnsupported && (
          <section className="gm-folder" aria-label="Sync folder">
            <FolderSync {...ICON} size={22} />
            <div className="gm-folder-text">
              <strong>Folder sync isn't available here</strong>
              <span>
                Folder sync needs Chrome or Edge on a computer; reading and highlighting still work,
                and the Android/Windows apps sync too.
              </span>
            </div>
          </section>
        )}

        {entries.length === 0 ? (
          <div className="gm-empty">
            <BrandMark size={88} />
            <h1>Start your library</h1>
            <p>
              Add a PDF from this device, or drop one anywhere on this page. Select text to
              highlight it.
            </p>
            <div className="gm-actions">
              <button className="gm-primary" onClick={onAdd}>
                <Plus {...ICON} />
                Add PDF
              </button>
            </div>
            <p className="gm-empty-hint">
              With a sync folder, your PDFs, highlights and place follow you to your other devices.
            </p>
          </div>
        ) : (
          <section aria-label="Library">
            <div className="gm-lib-tools">
              <div className="gm-search" role="search">
                <Search size={18} strokeWidth={1.75} aria-hidden="true" />
                <label className="gm-sr" htmlFor={searchId}>
                  Search your library
                </label>
                <input
                  id={searchId}
                  type="search"
                  placeholder="Search your library"
                  autoComplete="off"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && query) {
                      e.stopPropagation();
                      setQuery("");
                    }
                  }}
                />
                {query && (
                  <button
                    className="gm-ghost gm-search-clear"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                  >
                    <X size={16} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="gm-sort">
                <label htmlFor={sortId}>Sort by</label>
                <select
                  id={sortId}
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                >
                  {SORTS.map((key) => (
                    <option key={key} value={key}>
                      {SORT_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              {onExportHighlights && anyHighlights && (
                <Popover
                  label="Export all highlights"
                  icon={<Download {...ICON} />}
                  text="Export"
                  align="end"
                >
                  {(close) => (
                    <>
                      {EXPORTS.map(([format, label]) => (
                        <MenuItem
                          key={format}
                          onClick={() => {
                            close();
                            onExportHighlights(format);
                          }}
                        >
                          {label}
                        </MenuItem>
                      ))}
                    </>
                  )}
                </Popover>
              )}
            </div>

            {tags.length > 0 && (
              <div className="gm-tag-filter" role="group" aria-label="Show documents tagged">
                <button className="gm-tag" aria-pressed={!tag} onClick={() => setTag("")}>
                  All
                </button>
                {tags.map((t) => (
                  <button
                    key={t}
                    className="gm-tag"
                    aria-pressed={t === tag}
                    onClick={() => setTag(t === tag ? "" : t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            <p className="gm-sr" role="status">
              {filtering
                ? `${shown.length} ${shown.length === 1 ? "document matches" : "documents match"}`
                : ""}
            </p>

            {shown.length === 0 && found.length > 0 ? null : shown.length === 0 ? (
              <div className="gm-empty gm-empty-small">
                <h2>No documents match “{query.trim()}”</h2>
                <p>Check the spelling, or try a shorter search.</p>
                <button onClick={() => setQuery("")}>Clear search</button>
              </div>
            ) : (
              <ul className="gm-grid">
                {shown.map((entry) => (
                  <Card
                    key={entry.id}
                    entry={entry}
                    highlights={highlightCounts ? (highlightCounts.get(entry.id) ?? 0) : undefined}
                    loadCover={loadCover}
                    coverRevision={coverRevision}
                    opening={opening === entry.id}
                    localOnly={!!uploads?.checked && !uploads.copied.has(entry.id)}
                    onOpen={onOpen}
                    onRename={onRename}
                    onEditTags={onEditTags}
                    onRemove={(removed) => {
                      // The card is about to vanish with the keyboard focus on it: hand the
                      // focus to a neighbour (or the search box) so nobody loses their place.
                      const at = shown.findIndex((e) => e.id === removed.id);
                      const next = shown[at + 1] ?? shown[at - 1];
                      onRemove(removed);
                      setTimeout(() => {
                        const target = next
                          ? document.querySelector<HTMLElement>(
                              `[data-entry="${CSS.escape(next.id)}"] .gm-card-open`,
                            )
                          : document.getElementById(searchId);
                        target?.focus();
                      }, 0);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        )}

        {found.length > 0 && onOpenAt && (
          <section className="gm-hits" aria-label="In your highlights">
            <h2>In your highlights</h2>
            <ul>
              {found.map((hit) => (
                <li key={`${hit.entry.id}-${hit.annotationId}`}>
                  <button
                    className="gm-hit"
                    style={{ ["--c" as string]: colorToCss(hit.color) }}
                    onClick={() =>
                      onOpenAt(hit.entry, { page: hit.page, annotation: hit.annotationId })
                    }
                  >
                    <span className="gm-hit-where">
                      {hit.entry.name} · page {hit.page}
                    </span>
                    {hit.quote && <q>{hit.quote}</q>}
                    {hit.note && <span className="gm-hit-note">{hit.note}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {elsewhere.length > 0 && (
          <section className="gm-elsewhere" aria-label="On your other devices">
            <h2>On your other devices</h2>
            <p>
              These are in your sync folder but not on this device. Open one and your highlights and
              place are already waiting.
            </p>
            <ul>
              {elsewhere.map((e) => {
                const fetchable = canFetchElsewhere && !!e.file;
                return (
                  <li key={e.fingerprint}>
                    <span className="gm-elsewhere-text">
                      <span className="gm-elsewhere-name" title={e.name}>
                        {e.name}
                      </span>
                      <span className="gm-card-meta">
                        Page {e.page} of {e.numPages}
                      </span>
                    </span>
                    <button
                      onClick={() => onOpenElsewhere(e)}
                      disabled={opening === e.fingerprint}
                      aria-busy={opening === e.fingerprint || undefined}
                    >
                      {opening === e.fingerprint ? "Opening…" : fetchable ? "Open" : "Add PDF"}
                    </button>
                    <button
                      className="gm-ghost"
                      onClick={() => onDismissElsewhere(e)}
                      aria-label={`Hide ${e.name}`}
                    >
                      <X size={16} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

function Card({
  entry,
  highlights,
  loadCover,
  coverRevision,
  opening,
  localOnly,
  onOpen,
  onRename,
  onEditTags,
  onRemove,
}: {
  entry: LibraryEntry;
  highlights: number | undefined;
  loadCover(id: string): Promise<Blob | undefined>;
  coverRevision: number;
  opening: boolean;
  /** No copy of this PDF in the sync folder yet, so other devices can't open it. */
  localOnly?: boolean;
  onOpen(entry: LibraryEntry): void;
  onRename(entry: LibraryEntry): void;
  onEditTags?(entry: LibraryEntry): void;
  onRemove(entry: LibraryEntry): void;
}) {
  const cover = useCoverUrl(entry.id, loadCover, coverRevision);
  const progress = progressOf(entry);
  const marks =
    highlights === undefined
      ? ""
      : highlights === 0
        ? "No highlights"
        : `${highlights} ${highlights === 1 ? "highlight" : "highlights"}`;

  return (
    <li className="gm-card" data-entry={entry.id} data-opening={opening || undefined}>
      <button
        className="gm-card-open"
        onClick={() => onOpen(entry)}
        disabled={opening}
        aria-label={`${entry.name}, page ${entry.page} of ${entry.numPages}${marks ? `, ${marks}` : ""}`}
      >
        <span className="gm-cover" style={{ ["--cover" as string]: coverFor(entry.id) }}>
          {cover ? (
            <img src={cover} alt="" decoding="async" draggable={false} />
          ) : (
            <span className="gm-cover-title">{entry.name}</span>
          )}
          {opening && (
            <span className="gm-cover-busy" role="status">
              <span className="gm-spinner" aria-hidden="true" />
              Opening…
            </span>
          )}
        </span>
        <span className="gm-card-body">
          <span className="gm-card-title" title={entry.name}>
            {entry.name}
          </span>
          <span className="gm-progress" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </span>
          <span className="gm-card-meta">
            Page {entry.page} of {entry.numPages}
          </span>
          {marks && <span className="gm-card-meta">{marks}</span>}
          {localOnly && (
            <span className="gm-card-meta" title="Not copied to the sync folder yet">
              Only on this device
            </span>
          )}
          {entry.tags && entry.tags.length > 0 && (
            <span className="gm-card-tags">
              {entry.tags.map((t) => (
                <span key={t} className="gm-tag gm-tag-small">
                  {t}
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
      <Popover
        label={`Actions for ${entry.name}`}
        icon={<EllipsisVertical {...ICON} />}
        caret={false}
        align="end"
        className="gm-card-actions"
      >
        {(close) => (
          <>
            <MenuItem
              icon={<Pencil {...ICON} />}
              onClick={() => {
                close();
                onRename(entry);
              }}
            >
              Rename
            </MenuItem>
            {onEditTags && (
              <MenuItem
                icon={<Tag {...ICON} />}
                onClick={() => {
                  close();
                  onEditTags(entry);
                }}
              >
                Tags…
              </MenuItem>
            )}
            <MenuItem
              icon={<Trash2 {...ICON} />}
              danger
              onClick={() => {
                close(false);
                onRemove(entry);
              }}
            >
              Remove from library
            </MenuItem>
          </>
        )}
      </Popover>
    </li>
  );
}

function SyncCard({
  folderName,
  status,
  copyPdfs,
  onCopyPdfs,
  uploads,
  onPickFolder,
  onReconnect,
  onSyncNow,
  onStopSyncing,
}: {
  folderName?: string;
  status: SyncStatus;
  copyPdfs?: boolean;
  onCopyPdfs?(on: boolean): void;
  uploads?: UploadState;
  onPickFolder(): void;
  onReconnect(): void;
  onSyncNow(): void;
  onStopSyncing?(): void;
}) {
  const broken = status.kind === "error";
  return (
    <section className="gm-folder" aria-label="Sync folder">
      <FolderSync {...ICON} size={22} />
      <div className="gm-folder-text">
        <strong>
          {status.kind === "needs-permission"
            ? `Reconnect ${folderName}`
            : folderName || "Sync folder"}
        </strong>
        <span data-tone={broken ? "warn" : undefined}>
          {!folderName
            ? "Pick a folder in Google Drive and your library, highlights and place follow you between devices."
            : status.kind === "needs-permission"
              ? "Allow access to keep syncing. Your highlights are safe on this device."
              : broken
                ? `${describeStatus(status, folderName)} Your highlights are safe on this device.`
                : describeStatus(status, folderName)}
        </span>
      </div>
      {status.kind === "needs-permission" ? (
        <>
          <button className="gm-primary" onClick={onReconnect}>
            Reconnect
          </button>
          <button onClick={onPickFolder}>Choose another</button>
          {onStopSyncing && (
            <button className="gm-ghost" onClick={onStopSyncing}>
              Stop syncing
            </button>
          )}
        </>
      ) : (
        <>
          {folderName && (
            <button onClick={onSyncNow} disabled={status.kind === "syncing"}>
              <RefreshCw
                {...ICON}
                size={18}
                data-spinning={status.kind === "syncing" || undefined}
              />
              {broken ? "Try again" : "Sync now"}
            </button>
          )}
          <button
            className={!folderName || broken ? "gm-primary" : undefined}
            onClick={onPickFolder}
          >
            {!folderName ? "Choose folder" : broken ? "Choose another" : "Change"}
          </button>
          {folderName && onStopSyncing && (
            <button className="gm-ghost" onClick={onStopSyncing}>
              Stop syncing
            </button>
          )}
        </>
      )}
      {folderName && copyPdfs !== undefined && onCopyPdfs && (
        <label className="gm-folder-option">
          <input
            type="checkbox"
            checked={copyPdfs}
            onChange={(event) => onCopyPdfs(event.target.checked)}
          />
          Keep a copy of each PDF here, so your other devices can open it
        </label>
      )}
      {folderName && uploads?.progress && (
        <span className="gm-folder-note" role="status">
          Uploading PDFs to {folderName}:{" "}
          {uploads.progress.done + 1 > uploads.progress.total
            ? uploads.progress.total
            : uploads.progress.done + 1}{" "}
          of {uploads.progress.total}…
        </span>
      )}
      {folderName && !uploads?.progress && uploads?.error && (
        <span className="gm-folder-note" data-tone="warn" role="status">
          Some PDFs couldn't be copied to the folder yet. {uploads.error} It will try again.
        </span>
      )}
    </section>
  );
}

/** Placeholder shown while the library is read from this device. */
export function LibrarySkeleton() {
  return (
    <main className="gm-library" aria-busy="true" aria-label="Loading your library">
      <div className="gm-library-inner">
        <header className="gm-lib-head">
          <span className="gm-wordmark">
            <BrandMark size={28} />
            Glimmark
          </span>
        </header>
        <ul className="gm-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="gm-card gm-skeleton">
              <div className="gm-cover" />
              <div className="gm-card-body">
                <span className="gm-skeleton-line" />
                <span className="gm-skeleton-line short" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
