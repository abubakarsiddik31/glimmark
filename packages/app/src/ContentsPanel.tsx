import { Thumbnails, type LoadedPdf, type OutlineNode } from "@glimmark/viewer";
import type { Rotation } from "@glimmark/core";
import { X } from "lucide-react";
import { useState } from "react";

export type SideTab = "contents" | "pages";

const TABS: SideTab[] = ["contents", "pages"];

interface Props {
  pdf: LoadedPdf;
  tab: SideTab;
  outline: OutlineNode[] | undefined;
  page: number;
  rotation: Rotation;
  onTab(tab: SideTab): void;
  onGoTo(page: number): void;
  onClose(): void;
}

/** Left sidebar: the PDF's table of contents, and page thumbnails. */
export function ContentsPanel({
  pdf,
  tab,
  outline,
  page,
  rotation,
  onTab,
  onGoTo,
  onClose,
}: Props) {
  return (
    <aside className="gm-side" aria-label="Contents and pages">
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
              {t === "contents" ? "Contents" : "Pages"}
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
        {tab === "pages" ? (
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
