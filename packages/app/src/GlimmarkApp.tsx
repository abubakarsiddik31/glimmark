import type { LoadedPdf, PdfLoadError } from "@glimmark/viewer";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  describeLoadError,
  describeStorageError,
  ensureRoom,
  isQuotaError,
  OUT_OF_SPACE,
} from "./errors";
import { LibraryScreen, LibrarySkeleton } from "./LibraryScreen";
import { libraryTags, searchHighlights, toCatalogEntry, withSyncedTags } from "./libraryModel";
import { loadWithPassword, type AskPassword } from "./loadFlow";
import { PasswordDialog } from "./PasswordDialog";
import type { PickedPdf, PlatformAdapter, SyncFolder } from "./platform";
import { ReaderSkeleton } from "./ReaderSkeleton";
import { ReaderCrashed } from "./ReaderCrashed";
import { RenameDialog } from "./RenameDialog";
import { TagsDialog } from "./TagsDialog";
import {
  libraryHighlightsToCsv,
  libraryHighlightsToJson,
  libraryHighlightsToMarkdown,
  type CatalogEntry,
} from "@glimmark/core";
import { downloadText } from "./exporting";
import { openStorage, type LibraryEntry, type Storage } from "./storage";
import { readPref, usePref, writePref } from "./usePref";
import { SyncManager } from "./sync/SyncManager";
import { useShelf, useSyncStatus, useUploads } from "./sync/useSyncStatus";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { ToastView, useToast } from "./ui/Toast";
import { useFileDrop, type DroppedFiles } from "./useFileDrop";
import "./styles.css";

// The reader pulls in PDF.js, which is most of the app. Load it when a document is opened.
const ReaderScreen = lazy(() =>
  import("./ReaderScreen").then((module) => ({ default: module.ReaderScreen })),
);
const loadViewer = () => import("@glimmark/viewer");

interface Session {
  storage: Storage;
  deviceId: string;
  manager: SyncManager;
}

/** The setting that keeps a copy of each PDF in the sync folder. On unless turned off. */
const COPY_PDFS_PREF = "copyPdfsToFolder";

/** A PDF on its way into the library, with the name to give it when it differs from its file's. */
type IncomingPdf = PickedPdf & { title?: string };

const BACKGROUND_SYNC_MS = 2 * 60 * 1000;
const MIN_TRIGGER_GAP_MS = 5000;
const POSITION_SAVE_MS = 400;

/** Stand-in so the status hook can be called before the session exists. */
const NO_MANAGER = new SyncManager(
  { get: async () => undefined, put: async () => undefined, list: async () => [] },
  "none",
);

const idle = () =>
  new Promise<void>((resolve) => {
    if ("requestIdleCallback" in window)
      window.requestIdleCallback(() => resolve(), { timeout: 2000 });
    else setTimeout(resolve, 200);
  });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function GlimmarkApp({ platform }: { platform: PlatformAdapter }) {
  const [session, setSession] = useState<Session>();
  const [bootError, setBootError] = useState(false);
  const [bootAttempt, setBootAttempt] = useState(0);
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>();
  const [coverRevision, setCoverRevision] = useState(0);
  const [reading, setReading] = useState<{
    entry: LibraryEntry;
    pdf: LoadedPdf;
    /** A mark to select once the reader is up (a highlight search result). */
    focus?: string;
  }>();
  const [opening, setOpening] = useState<string>();
  const [renaming, setRenaming] = useState<LibraryEntry>();
  const [tagging, setTagging] = useState<LibraryEntry>();
  const [password, setPassword] = useState<{
    name: string;
    retry: boolean;
    answer(password: string | undefined): void;
  }>();
  const [folder, setFolder] = useState<SyncFolder>();
  const toast = useToast();
  const notify = toast.api;

  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  });
  /** Documents being added right now, so two overlapping adds of one file store it once. */
  const adding = useRef(new Set<string>());
  /** Entries removed from view whose deletion waits for the chance to undo it to pass. */
  const pending = useRef(new Map<string, LibraryEntry>());
  const position = useRef<{ id: string; page: number; offset: number }>(undefined);
  const positionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const triedCovers = useRef(new Set<string>());
  const removeEntryRef = useRef<(entry: LibraryEntry) => void>(() => undefined);
  const readingRef = useRef<typeof reading>(undefined);
  useEffect(() => {
    readingRef.current = reading;
  });

  // --- Start up ------------------------------------------------------------------------------
  useEffect(() => {
    void (async () => {
      let manager: SyncManager;
      try {
        const storage = await openStorage();
        const [deviceId, list] = await Promise.all([storage.deviceId(), storage.listLibrary()]);
        manager = new SyncManager(
          {
            get: (fp) => storage.getDoc(fp),
            put: (doc) => storage.putDoc(doc),
            list: () => storage.listDocs(),
          },
          deviceId,
          Date.now,
          async () => (await storage.listLibrary()).map(toCatalogEntry),
          {
            read: (id) => storage.getPdf(id),
            enabled: () => readPref(COPY_PDFS_PREF, true),
            orphans: {
              load: () => readPref<Record<string, number>>("pdfCopyOrphans", {}),
              save: (seen) => writePref("pdfCopyOrphans", seen),
            },
          },
        );
        setSession({ storage, deviceId, manager });
        setEntries(list);
        setBootError(false);
      } catch {
        setBootError(true);
        return;
      }

      // Pick up the folder chosen last time. A folder that can't be restored only turns sync off:
      // it must never keep the reader out of their own documents.
      try {
        const saved = await platform.restoreSyncFolder?.();
        if (!saved) return;
        setFolder(saved);
        if ((await saved.state()) === "ready") {
          manager.setFolder(saved.folder);
          void manager.syncAll();
        } else {
          manager.setFolder(undefined, true);
        }
      } catch {
        manager.setFolder(undefined);
      }
    })();
  }, [platform, bootAttempt]);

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
    // A host that sees files change on disk syncs at once, without waiting for the interval.
    const stopWatching = folder?.onChange?.(() => {
      if (document.visibilityState === "hidden") return;
      last = Date.now();
      void manager.syncAll();
    });
    document.addEventListener("visibilitychange", trigger);
    window.addEventListener("focus", trigger);
    window.addEventListener("online", trigger);
    return () => {
      clearInterval(interval);
      stopWatching?.();
      document.removeEventListener("visibilitychange", trigger);
      window.removeEventListener("focus", trigger);
      window.removeEventListener("online", trigger);
    };
  }, [manager, syncing, folder]);

  // A position another device just saved moves the library card, unless that PDF is open.
  useEffect(() => {
    if (!manager || !session) return;
    return manager.onDocUpdated((doc) => {
      const there = doc.readingPosition;
      if (!there || there.deviceId === session.deviceId) return;
      if (readingRef.current?.entry.id === doc.fingerprint) return;
      const entry = entriesRef.current.find((e) => e.id === doc.fingerprint);
      if (!entry || (entry.page === there.page && entry.offset === there.offset)) return;
      const moved = { ...entry, page: there.page, offset: there.offset };
      void session.storage.putEntry(moved).catch(() => undefined);
      setEntries((all) => all.map((e) => (e.id === moved.id ? moved : e)));
    });
  }, [manager, session]);

  // Documents other devices have that this one doesn't, unless the reader waved them away.
  const shelf = useShelf(manager ?? NO_MANAGER);
  const [dismissed, setDismissed] = usePref<string[]>("dismissedElsewhere", []);
  const elsewhere = useMemo(
    () =>
      [...shelf.values()]
        .filter((e) => !entries.some((l) => l.id === e.fingerprint))
        .filter((e) => !dismissed.includes(e.fingerprint))
        .sort((a, b) => b.openedAt - a.openedAt),
    [shelf, entries, dismissed],
  );

  // Tags changed on another device since they last changed here replace this device's.
  useEffect(() => {
    if (!session) return;
    const changed = withSyncedTags(entries, shelf);
    if (changed.length === 0) return;
    const byId = new Map(changed.map((e) => [e.id, e]));
    let live = true;
    // Stored first, shown after: a failed write is simply retried at the next sync.
    void Promise.all(changed.map((entry) => session.storage.putEntry(entry))).then(
      () => {
        if (!live) return;
        entriesRef.current = entriesRef.current.map((e) => byId.get(e.id) ?? e);
        setEntries((all) => all.map((e) => byId.get(e.id) ?? e));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [shelf, entries, session]);

  // A document the reader hid and later added here is no longer "elsewhere": forget the hiding, so
  // removing it again lets it come back on the shelf.
  useEffect(() => {
    if (dismissed.some((id) => entries.some((e) => e.id === id))) {
      setDismissed(dismissed.filter((id) => !entries.some((e) => e.id === id)));
    }
  }, [entries, dismissed, setDismissed]);

  // --- Library facts: highlight counts and covers --------------------------------------------
  const lastSynced = status.kind === "idle" ? status.lastSynced : undefined;
  const inLibrary = reading === undefined;
  useEffect(() => {
    if (!session || !inLibrary) return;
    let live = true;
    void session.storage
      .countHighlights()
      .then((found) => live && setCounts(found))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [session, inLibrary, lastSynced]);

  // Documents added before covers existed (or on another visit) get one when the app is idle.
  useEffect(() => {
    if (!session || !inLibrary || entries.length === 0) return;
    let cancelled = false;
    void (async () => {
      for (const entry of entries) {
        if (cancelled) return;
        if (triedCovers.current.has(entry.id)) continue;
        try {
          if (await session.storage.getThumb(entry.id)) {
            triedCovers.current.add(entry.id);
            continue;
          }
          await idle();
          if (cancelled) return;
          const data = await session.storage.getPdf(entry.id);
          if (data) {
            const { loadPdf, renderCover } = await loadViewer();
            const pdf = await loadPdf(data);
            const cover = await renderCover(pdf);
            void pdf.close();
            if (cover) {
              await session.storage.putThumb(entry.id, cover);
              if (!cancelled) setCoverRevision((n) => n + 1);
            }
          }
        } catch {
          /* protected or damaged: it simply keeps the lettered cover */
        }
        triedCovers.current.add(entry.id);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, inLibrary, entries]);

  async function exportAllHighlights(format: "md" | "csv" | "json") {
    if (!session) return;
    try {
      const docs = await Promise.all(
        [...entriesRef.current]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(async (entry) => {
            const doc = await session.storage.getDoc(entry.id);
            return doc ? { ...doc, title: entry.name } : undefined;
          }),
      );
      const titled = docs.filter((d) => d !== undefined);
      const text =
        format === "csv"
          ? libraryHighlightsToCsv(titled)
          : format === "json"
            ? libraryHighlightsToJson(titled)
            : libraryHighlightsToMarkdown(titled);
      await downloadText(text, "Glimmark highlights", format, platform.exporter);
    } catch {
      notify.show("Couldn't export the highlights. Try again.", { tone: "error" });
    }
  }

  const findHighlights = useCallback(
    async (query: string) => {
      if (!session) return [];
      const docs = await Promise.all(
        entriesRef.current.map(async (entry) => {
          const doc = await session.storage.getDoc(entry.id).catch(() => undefined);
          return doc ? { entry, doc } : undefined;
        }),
      );
      return searchHighlights(
        query,
        docs.filter((d) => d !== undefined),
      );
    },
    [session],
  );

  const loadCover = useCallback(
    (id: string) => session?.storage.getThumb(id) ?? Promise.resolve(undefined),
    [session],
  );

  // --- Opening and adding PDFs ---------------------------------------------------------------
  const askPassword = useCallback(
    (name: string): AskPassword =>
      (retry) =>
        new Promise((resolve) =>
          setPassword({
            name,
            retry,
            answer: (value) => {
              setPassword(undefined);
              resolve(value);
            },
          }),
        ),
    [],
  );

  const unhide = useCallback((id: string) => {
    pending.current.delete(id);
    setHidden((all) => {
      if (!all.has(id)) return all;
      const next = new Set(all);
      next.delete(id);
      return next;
    });
  }, []);

  const openEntry = useCallback(
    /** `at` opens at a search hit's page, and selects its mark, instead of where reading stopped. */
    async (entry: LibraryEntry, ready?: LoadedPdf, at?: { page: number; annotation?: string }) => {
      if (!session) return;
      setOpening(entry.id);
      try {
        let pdf = ready;
        if (!pdf) {
          const data = await session.storage.getPdf(entry.id);
          if (!data) {
            notify.show(
              `“${entry.name}” is no longer stored on this device. Remove it, then add the PDF again.`,
              {
                tone: "error",
                action: { label: "Remove", run: () => removeEntryRef.current(entry) },
              },
            );
            return;
          }
          const [{ loadPdf }] = await Promise.all([loadViewer(), import("./ReaderScreen")]);
          pdf = await loadWithPassword(data, loadPdf, askPassword(entry.name));
          if (!pdf) return; // the reader cancelled the password prompt
        }
        // A position saved on another device wins over the one remembered here.
        const doc = await session.storage.getDoc(entry.id).catch(() => undefined);
        const there = doc?.readingPosition;
        const elsewhere = at === undefined && there && there.deviceId !== session.deviceId;
        const resume = elsewhere && there.page !== entry.page ? there : undefined;
        const opened = {
          ...entry,
          openedAt: Date.now(),
          ...(at !== undefined
            ? { page: at.page, offset: 0 }
            : elsewhere
              ? { page: there.page, offset: there.offset }
              : {}),
        };
        if (resume)
          notify.show(`Continuing on page ${resume.page}, where you stopped on another device.`);
        await session.storage.putEntry(opened).catch(() => undefined);
        setEntries((all) => all.map((e) => (e.id === opened.id ? opened : e)));
        setReading({
          entry: opened,
          pdf,
          ...(at?.annotation ? { focus: at.annotation } : {}),
        });
      } catch (error) {
        const kind = (error as PdfLoadError | undefined)?.kind ?? "unknown";
        notify.show(describeLoadError(kind, entry.name), {
          tone: "error",
          action:
            kind === "damaged" || kind === "invalid"
              ? { label: "Remove", run: () => removeEntryRef.current(entry) }
              : undefined,
        });
      } finally {
        setOpening(undefined);
      }
    },
    [session, askPassword, notify],
  );

  const addFiles = useCallback(
    async (files: IncomingPdf[], skipped: string[] = []) => {
      if (!session) return;
      const failures: { name: string; message: string; quota: boolean }[] = [];
      const added: LibraryEntry[] = [];
      let alreadyThere = 0;
      let openAfter: { entry: LibraryEntry; pdf: LoadedPdf } | undefined;
      // A lone file is opened straight away, unless a document is open: then it only joins the
      // library, so a stray drop never throws the reader out of what they are reading.
      const single = files.length === 1 && readingRef.current === undefined;
      let landed: LibraryEntry | undefined;
      const viewer = files.length > 0 ? await loadViewer() : undefined;

      for (const [i, file] of files.entries()) {
        if (!single) notify.show(`Adding ${i + 1} of ${files.length}…`, { duration: 60_000 });
        let pdf: LoadedPdf | undefined;
        try {
          await ensureRoom(file.size);
          const data = await file.read();
          pdf = await loadWithPassword(data, viewer!.loadPdf, askPassword(file.name));
          if (!pdf) continue; // cancelled at the password prompt

          if (adding.current.has(pdf.fingerprint)) {
            // Another add is storing this very file; it lands in the library from there.
            alreadyThere += 1;
            void pdf.close();
            continue;
          }
          const existing = entriesRef.current.find((e) => e.id === pdf!.fingerprint);
          if (existing) {
            unhide(existing.id);
            alreadyThere += 1;
            landed = existing;
            if (single) openAfter = { entry: existing, pdf };
            else void pdf.close();
            continue;
          }

          const entry: LibraryEntry = {
            id: pdf.fingerprint,
            name: file.title?.trim() || pdf.title?.trim() || file.name.replace(/\.pdf$/i, ""),
            numPages: pdf.numPages,
            page: 1,
            openedAt: Date.now(),
          };
          adding.current.add(entry.id);
          try {
            await session.storage.putPdf(entry.id, data);
            await session.storage.putEntry(entry);
          } catch (error) {
            await session.storage.removeEntry(entry.id).catch(() => undefined);
            throw error;
          } finally {
            adding.current.delete(entry.id);
          }
          entriesRef.current = [...entriesRef.current, entry];
          setEntries((all) => (all.some((e) => e.id === entry.id) ? all : [...all, entry]));
          added.push(entry);
          landed = entry;
          void viewer!.renderCover(pdf).then(async (cover) => {
            if (!cover) return;
            await session.storage.putThumb(entry.id, cover).catch(() => undefined);
            setCoverRevision((n) => n + 1);
          });
          if (single) openAfter = { entry, pdf };
          else void pdf.close();
        } catch (error) {
          if (pdf) void pdf.close();
          const kind = (error as PdfLoadError | undefined)?.kind;
          failures.push({
            name: file.name,
            quota: isQuotaError(error),
            message: kind
              ? describeLoadError(kind, file.name)
              : isQuotaError(error)
                ? OUT_OF_SPACE
                : describeStorageError(error, file.name),
          });
        }
      }

      if (added.length > 0) void navigator.storage?.persist?.().catch(() => undefined);
      if (openAfter) {
        notify.dismiss();
        await openEntry(openAfter.entry, openAfter.pdf);
        return;
      }

      const lines: string[] = [];
      if (added.length > 0) lines.push(`Added ${plural(added.length, "PDF", "PDFs")}.`);
      if (alreadyThere > 0 && !single) {
        lines.push(`${plural(alreadyThere, "was", "were")} already in your library.`);
      }
      if (skipped.length > 0) {
        lines.push(
          skipped.length === 1
            ? `Skipped “${skipped[0]}” because it isn't a PDF.`
            : `Skipped ${skipped.length} files that aren't PDFs.`,
        );
      }
      if (failures.length > 0) {
        lines.push(
          failures.length === 1
            ? failures[0]!.message
            : `${failures.length} files couldn't be added: ${failures.map((f) => f.name).join(", ")}.${
                failures.every((f) => f.quota) ? ` ${OUT_OF_SPACE}` : ""
              }`,
        );
      }
      if (lines.length > 0) {
        const open = landed && files.length === 1 ? landed : undefined;
        notify.show(lines.join(" "), {
          tone: failures.length > 0 || skipped.length > 0 ? "error" : undefined,
          action: open ? { label: "Open", run: () => void openEntry(open) } : undefined,
        });
      } else notify.dismiss();
    },
    [session, askPassword, notify, openEntry, unhide],
  );
  const addFilesRef = useRef(addFiles);
  useEffect(() => {
    addFilesRef.current = addFiles;
  });

  const [copyPdfs, setCopyPdfs] = usePref<boolean>(COPY_PDFS_PREF, true);
  const canFetchPdfs = !!folder && !!manager?.canFetchPdfs();
  const uploads = useUploads(manager ?? NO_MANAGER);

  function changeCopyPdfs(on: boolean) {
    setCopyPdfs(on);
    // Turning it on uploads what is missing now rather than at the next background sync.
    if (on) void session?.manager.syncAll();
  }

  function askToAdd(entry: CatalogEntry, message: string) {
    notify.show(message, { action: { label: "Add PDF", run: () => void add() } });
  }

  async function openElsewhere(entry: CatalogEntry) {
    if (!session || opening) return;
    if (!entry.file || !session.manager.canFetchPdfs()) {
      askToAdd(
        entry,
        `Add “${entry.name}” on this device to open it. Your highlights and place are waiting.`,
      );
      return;
    }
    setOpening(entry.fingerprint);
    let bytes: Uint8Array | undefined;
    try {
      bytes = await session.manager.fetchPdf(entry.file);
    } catch {
      bytes = undefined;
    } finally {
      setOpening(undefined);
    }
    if (!bytes) {
      askToAdd(
        entry,
        `“${entry.name}” isn't in your sync folder on this device yet. Drive may still be downloading it: try again in a moment, or add the PDF yourself.`,
      );
      return;
    }
    // Bring its highlights and place across first, so it opens where you stopped.
    await session.manager.syncDoc(entry.fingerprint).catch(() => undefined);
    const data = bytes;
    await addFiles([
      { name: `${entry.name}.pdf`, title: entry.name, size: data.length, read: async () => data },
    ]);
  }

  async function add() {
    const picked = await platform.pickPdfs();
    if (picked.length > 0) void addFiles(picked);
  }

  const dropping = useFileDrop(
    useCallback(({ pdfs, skipped }: DroppedFiles) => {
      // From the reader, drops are added quietly to the library instead of leaving the page.
      void addFilesRef.current(pdfs, skipped);
    }, []),
  );
  // Only once the library has loaded: files handed over before that would have nowhere to go.
  useEffect(
    () =>
      session ? platform.onOpenFiles?.((files) => void addFilesRef.current(files)) : undefined,
    [platform, session],
  );

  // --- Remove (with undo) and rename ----------------------------------------------------------
  const commitRemoval = useCallback(
    async (id: string) => {
      if (!pending.current.delete(id) || !session) return;
      try {
        await session.storage.removeEntry(id);
        localStorage.removeItem(`glimmark:view:${id}`);
      } catch {
        /* it stays in storage and shows up again next time, which is the safe way to fail */
      }
      setEntries((all) => all.filter((e) => e.id !== id));
      setHidden((all) => {
        const next = new Set(all);
        next.delete(id);
        return next;
      });
    },
    [session],
  );

  const removeEntry = useCallback(
    (entry: LibraryEntry) => {
      pending.current.set(entry.id, entry);
      setHidden((all) => new Set(all).add(entry.id));
      notify.show(`Removed “${entry.name}” from your library.`, {
        action: { label: "Undo", run: () => unhide(entry.id) },
        onExpire: () => void commitRemoval(entry.id),
      });
    },
    [notify, unhide, commitRemoval],
  );
  useEffect(() => {
    removeEntryRef.current = removeEntry;
  });

  // A removal still waiting for its undo window is finished when the page goes away.
  useEffect(() => {
    const finish = () => pending.current.forEach((_, id) => void commitRemoval(id));
    window.addEventListener("pagehide", finish);
    return () => window.removeEventListener("pagehide", finish);
  }, [commitRemoval]);

  async function rename(entry: LibraryEntry, name: string) {
    setRenaming(undefined);
    if (!session || name === entry.name) return;
    const renamed = { ...(entriesRef.current.find((e) => e.id === entry.id) ?? entry), name };
    try {
      await session.storage.putEntry(renamed);
      setEntries((all) => all.map((e) => (e.id === renamed.id ? renamed : e)));
    } catch (error) {
      notify.show(describeStorageError(error, entry.name), { tone: "error" });
    }
  }

  async function saveTags(entry: LibraryEntry, tags: string[]) {
    setTagging(undefined);
    if (!session) return;
    const current = entriesRef.current.find((e) => e.id === entry.id) ?? entry;
    const tagged: LibraryEntry = { ...current, tags, tagsAt: Date.now() };
    if (tags.length === 0) delete tagged.tags;
    try {
      await session.storage.putEntry(tagged);
      entriesRef.current = entriesRef.current.map((e) => (e.id === tagged.id ? tagged : e));
      setEntries((all) => all.map((e) => (e.id === tagged.id ? tagged : e)));
      // Publish the change now rather than at the next background sync.
      if (folder) void session.manager.syncAll();
    } catch (error) {
      notify.show(describeStorageError(error, entry.name), { tone: "error" });
    }
  }

  // --- Sync folder ---------------------------------------------------------------------------
  async function pickFolder() {
    if (!session) return;
    try {
      const picked = await platform.pickSyncFolder?.();
      if (!picked) return;
      setFolder(picked);
      session.manager.setFolder(picked.folder);
      void session.manager.syncAll();
    } catch {
      notify.show("Couldn't use that folder. Check that Glimmark is allowed to write to it.", {
        tone: "error",
      });
    }
  }

  async function stopSyncing() {
    if (!session) return;
    try {
      await platform.forgetSyncFolder?.();
    } catch {
      /* the folder is forgotten here either way; at worst it is offered again next start */
    }
    session.manager.setFolder(undefined);
    setFolder(undefined);
    notify.show(
      "Syncing stopped. Your PDFs and highlights stay on this device, and the folder keeps what was synced.",
    );
  }

  const reconnect = useCallback(async () => {
    if (!session || !folder) return;
    try {
      if (await folder.requestAccess()) {
        session.manager.setFolder(folder.folder);
        void session.manager.syncAll();
      } else {
        notify.show(
          "Access wasn't allowed, so syncing stays off. Your highlights are safe on this device.",
          {
            tone: "error",
          },
        );
      }
    } catch {
      notify.show("Couldn't reconnect the sync folder. Try choosing it again.", { tone: "error" });
    }
  }, [session, folder, notify]);

  // --- Reading position ----------------------------------------------------------------------
  const commitPosition = useCallback(() => {
    clearTimeout(positionTimer.current);
    const at = position.current;
    position.current = undefined;
    if (!at || !session) return;
    const entry = entriesRef.current.find((e) => e.id === at.id);
    if (!entry) return;
    const next = { ...entry, page: at.page, offset: at.offset };
    void session.storage.putEntry(next).catch(() => undefined);
    setEntries((all) => all.map((e) => (e.id === next.id ? next : e)));
  }, [session]);

  const savePosition = useCallback(
    (page: number, offset: number) => {
      if (!reading) return;
      position.current = { id: reading.entry.id, page, offset };
      clearTimeout(positionTimer.current);
      positionTimer.current = setTimeout(commitPosition, POSITION_SAVE_MS);
    },
    [reading, commitPosition],
  );

  useEffect(() => {
    window.addEventListener("pagehide", commitPosition);
    return () => window.removeEventListener("pagehide", commitPosition);
  }, [commitPosition]);

  const closeReader = useCallback(() => {
    commitPosition();
    const pdf = reading?.pdf;
    setReading(undefined);
    // Freed once the reader is off screen, so its pages never draw from a closed document.
    if (pdf) setTimeout(() => void pdf.close(), 1000);
  }, [commitPosition, reading]);

  // --- Render --------------------------------------------------------------------------------
  const visible = useMemo(() => entries.filter((e) => !hidden.has(e.id)), [entries, hidden]);

  if (bootError) {
    return (
      <div className="gm-app">
        <main className="gm-empty gm-boot-error" role="alert">
          <h1>Glimmark can't store anything here</h1>
          <p>
            This browser is blocking local storage, which Glimmark needs to keep your PDFs and
            highlights on this device. It often happens in private windows. Open Glimmark in a
            normal window and try again.
          </p>
          <button className="gm-primary" onClick={() => setBootAttempt((n) => n + 1)}>
            Try again
          </button>
        </main>
      </div>
    );
  }
  if (!session)
    return (
      <div className="gm-app">
        <LibrarySkeleton />
      </div>
    );

  return (
    <div className="gm-app">
      {reading ? (
        <ErrorBoundary
          key={reading.entry.id}
          onError={(error) => console.error("The reader stopped", error)}
          fallback={(_, retry) => (
            <ReaderCrashed name={reading.entry.name} onRetry={retry} onBack={closeReader} />
          )}
        >
          <Suspense fallback={<ReaderSkeleton title={reading.entry.name} />}>
            <ReaderScreen
              key={reading.entry.id}
              storage={session.storage}
              manager={session.manager}
              deviceId={session.deviceId}
              entry={reading.entry}
              pdf={reading.pdf}
              focusAnnotation={reading.focus}
              folderName={folder?.name}
              createOcrEngine={platform.createOcrEngine}
              exporter={platform.exporter}
              toast={notify}
              onBack={closeReader}
              onPosition={savePosition}
              onReconnect={() => void reconnect()}
            />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <LibraryScreen
          entries={visible}
          highlightCounts={counts}
          loadCover={loadCover}
          coverRevision={coverRevision}
          opening={opening}
          folderName={folder?.name}
          status={status}
          canPickFolder={!!platform.pickSyncFolder}
          folderSyncUnsupported={platform.platform === "web" && !platform.pickSyncFolder}
          onAdd={() => void add()}
          onOpen={(e) => void openEntry(e)}
          findHighlights={findHighlights}
          onExportHighlights={(format) => void exportAllHighlights(format)}
          onOpenAt={(e, hit) => void openEntry(e, undefined, hit)}
          elsewhere={elsewhere}
          canFetchElsewhere={canFetchPdfs}
          copyPdfs={canFetchPdfs ? copyPdfs : undefined}
          uploads={canFetchPdfs && copyPdfs && status.kind !== "off" ? uploads : undefined}
          onCopyPdfs={changeCopyPdfs}
          onOpenElsewhere={(e) => void openElsewhere(e)}
          onDismissElsewhere={(e) => setDismissed([...dismissed, e.fingerprint])}
          onRename={setRenaming}
          onEditTags={setTagging}
          onStopSyncing={platform.forgetSyncFolder ? () => void stopSyncing() : undefined}
          onRemove={removeEntry}
          onPickFolder={() => void pickFolder()}
          onReconnect={() => void reconnect()}
          onSyncNow={() => void session.manager.syncAll()}
        />
      )}

      {renaming && (
        <RenameDialog
          name={renaming.name}
          onSubmit={(name) => void rename(renaming, name)}
          onCancel={() => setRenaming(undefined)}
        />
      )}
      {tagging && (
        <TagsDialog
          name={tagging.name}
          tags={tagging.tags ?? []}
          known={libraryTags(entries)}
          onSubmit={(tags) => void saveTags(tagging, tags)}
          onCancel={() => setTagging(undefined)}
        />
      )}
      {password && (
        <PasswordDialog
          name={password.name}
          retry={password.retry}
          onSubmit={password.answer}
          onCancel={() => password.answer(undefined)}
        />
      )}
      {dropping && (
        <div className="gm-drop" aria-hidden="true">
          <div className="gm-drop-card">Drop PDFs to add them to your library</div>
        </div>
      )}
      <ToastView state={toast} />
    </div>
  );
}
