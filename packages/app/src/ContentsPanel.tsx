import { Thumbnails, type LoadedPdf, type OutlineNode } from "@glimmark/viewer";
import type { Bookmark, Rotation } from "@glimmark/core";
import { Trash2, X } from "lucide-react";
import { useState } from "react";

export type SideTab = "contents" | "pages" | "bookmarks";

const TABS: SideTab[] = ["contents", "pages", "bookmarks"];
const TAB_LABELS: Record<SideTab, string> = {
  contents: "Contents",
  pages: "Pages",
  bookmarks: "Bookmarks",
};

interface Props {
  pdf: LoadedPdf;
  tab: SideTab;
  outline: OutlineNode[] | undefined;
  page: number;
  rotation: Rotation;
  bookmarks: Bookmark[];
  onTab(tab: SideTab): void;
  onGoTo(page: number): void;
  onRenameBookmark(id: string, label: string): void;
  onRemoveBookmark(page: number): void;
  onClose(): void;
}

/** Left sidebar: the PDF's table of contents, and page thumbnails. */
export function ContentsPanel({
  pdf,
  tab,
  outline,
  page,
  rotation,
  bookmarks,
  onTab,
  onGoTo,
  onRenameBookmark,
  onRemoveBookmark,
  onClose,
}: Props) {
  return (
    <aside className="gm-side" aria-label="Contents, pages and bookmarks">
      <header className="gm-panel-head">
        <div className="gm-tabs" role="tablist" aria-label="Sidebar">
          {TABS.map((t) => (
            <button
              key={t}
              id={`gm-tab-${t}`}
              role="tab"
              aria-selected={tab === t}
              aria-controls="gm-side-panel"
              tabIndex={tab === t ? 0 : -1}
              className="gm-tab"
              onClick={() => onTab(t)}
              onKeyDown={(e) => {
                // Arrow keys move between tabs, as in any tab list.
                const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                const next =
                  e.key === "Home"
                    ? TABS[0]
                    : e.key === "End"
                      ? TABS[TABS.length - 1]
                      : step
                        ? TABS[(TABS.indexOf(t) + step + TABS.length) % TABS.length]
                        : undefined;
                if (!next) return;
                e.preventDefault();
                onTab(next);
                document.getElementById(`gm-tab-${next}`)?.focus();
              }}
            >
              {TAB_LABELS[t]}
            </button>
          ))}
        </div>
        <span className="gm-spacer" />
        <button className="gm-ghost" onClick={onClose} aria-label="Close sidebar">
          <X size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div
        id="gm-side-panel"
        role="tabpanel"
        aria-labelledby={`gm-tab-${tab}`}
        className="gm-side-body"
      >
        {tab === "bookmarks" ? (
          bookmarks.length === 0 ? (
            <div className="gm-panel-empty">
              <h3>No bookmarks</h3>
              <p>Press B, or the bookmark button at the bottom, to bookmark the page you are on.</p>
            </div>
          ) : (
            <ul className="gm-bookmarks">
              {bookmarks.map((b) => (
                <BookmarkRow
                  key={`${b.id}-${b.label ?? ""}`}
                  bookmark={b}
                  current={b.page === page}
                  onGoTo={onGoTo}
                  onRename={(label) => onRenameBookmark(b.id, label)}
                  onRemove={() => onRemoveBookmark(b.page)}
                />
              ))}
            </ul>
          )
        ) : tab === "pages" ? (
          <Thumbnails pdf={pdf} current={page} rotation={rotation} onSelect={onGoTo} />
        ) : outline === undefined ? (
          <p className="gm-panel-empty" aria-busy="true">
            Loading contents…
          </p>
        ) : outline.length === 0 ? (
          <div className="gm-panel-empty">
            <h3>No contents</h3>
            <p>This PDF has no table of contents. Use Pages to jump around.</p>
          </div>
        ) : (
          <nav className="gm-toc" aria-label="Table of contents">
            <OutlineList nodes={outline} onGoTo={onGoTo} />
          </nav>
        )}
      </div>
    </aside>
  );
}

/** One bookmark: jump to its page, name it, or remove it. */
function BookmarkRow({
  bookmark: b,
  current,
  onGoTo,
  onRename,
  onRemove,
}: {
  bookmark: Bookmark;
  current: boolean;
  onGoTo(page: number): void;
  onRename(label: string): void;
  onRemove(): void;
}) {
  const [label, setLabel] = useState(b.label ?? "");
  const id = `gm-bookmark-${b.id}`;
  return (
    <li className="gm-bookmark" data-current={current || undefined}>
      <button className="gm-ghost gm-bookmark-page" onClick={() => onGoTo(b.page)}>
        Page {b.page}
      </button>
      <label className="gm-sr" htmlFor={id}>
        Name for the bookmark on page {b.page}
      </label>
      <input
        id={id}
        className="gm-bookmark-label"
        placeholder="Add a name"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onBlur={() => label !== (b.label ?? "") && onRename(label)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      <button
        className="gm-ghost"
        onClick={onRemove}
        aria-label={`Remove the bookmark on page ${b.page}`}
      >
        <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}

function OutlineList({ nodes, onGoTo }: { nodes: OutlineNode[]; onGoTo(page: number): void }) {
  return (
    <ul>
      {nodes.map((node, i) => (
        <OutlineItem key={`${i}-${node.title}`} node={node} onGoTo={onGoTo} />
      ))}
    </ul>
  );
}

function OutlineItem({ node, onGoTo }: { node: OutlineNode; onGoTo(page: number): void }) {
  const [open, setOpen] = useState(false);
  const hasChildren = node.children.length > 0;
  return (
    <li>
      <div className="gm-toc-row">
        {hasChildren ? (
          <button
            className="gm-ghost gm-toc-toggle"
            aria-label={open ? "Collapse" : "Expand"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? "▾" : "▸"}
          </button>
        ) : (
          <span className="gm-toc-toggle" />
        )}
        <button
          className="gm-ghost gm-toc-link"
          disabled={node.page === undefined}
          onClick={() => node.page !== undefined && onGoTo(node.page)}
        >
          <span>{node.title}</span>
          {node.page !== undefined && <span className="gm-toc-page">{node.page}</span>}
        </button>
      </div>
      {hasChildren && open && <OutlineList nodes={node.children} onGoTo={onGoTo} />}
    </li>
  );
}
