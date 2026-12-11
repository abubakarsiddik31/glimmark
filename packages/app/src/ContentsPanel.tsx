import { Thumbnails, type LoadedPdf, type OutlineNode } from "@glimmark/viewer";
import type { Rotation } from "@glimmark/core";
import { X } from "lucide-react";
import { useState } from "react";

export type SideTab = "contents" | "pages";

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
        <div className="gm-tabs" role="tablist">
          {(["contents", "pages"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              className="gm-tab"
              onClick={() => onTab(t)}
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
