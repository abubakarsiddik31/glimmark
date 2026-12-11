import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useEffect, useRef } from "react";

interface Props {
  query: string;
  matchCase: boolean;
  /** 1-based position of the current match, or 0 when there is none. */
  current: number;
  total: number;
  searching: boolean;
  /** Increment to move focus back into the box (Ctrl+F pressed again). */
  focusNonce: number;
  onQuery(query: string): void;
  onMatchCase(on: boolean): void;
  onNext(): void;
  onPrev(): void;
  onClose(): void;
}

export function FindBar({
  query,
  matchCase,
  current,
  total,
  searching,
  focusNonce,
  onQuery,
  onMatchCase,
  onNext,
  onPrev,
  onClose,
}: Props) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [focusNonce]);

  const status = !query
    ? ""
    : searching && total === 0
      ? "Searching…"
      : total === 0
        ? "No results"
        : `${current} of ${total}`;

  return (
    <div className="gm-find" role="search">
      <label className="gm-sr" htmlFor="gm-find-input">
        Find in document
      </label>
      <input
        id="gm-find-input"
        ref={input}
        type="search"
        placeholder="Find in document"
        value={query}
        autoComplete="off"
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (e.shiftKey) onPrev();
            else onNext();
          } else if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
      />
      <span className="gm-find-count" role="status" aria-live="polite">
        {status}
      </span>
      <label className="gm-find-case">
        <input
          type="checkbox"
          checked={matchCase}
          onChange={(e) => onMatchCase(e.target.checked)}
        />
        Match case
      </label>
      <button
        className="gm-ghost"
        onClick={onPrev}
        disabled={total === 0}
        aria-label="Previous match"
      >
        <ChevronUp size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button className="gm-ghost" onClick={onNext} disabled={total === 0} aria-label="Next match">
        <ChevronDown size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button className="gm-ghost" onClick={onClose} aria-label="Close find">
        <X size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
