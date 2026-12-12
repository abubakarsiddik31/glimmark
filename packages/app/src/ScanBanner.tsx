import { Check, ScanText, X } from "lucide-react";
import type { OcrStatus } from "./useOcr";

interface Props {
  status: OcrStatus;
  /** The document looks scanned and the reader has not waved the offer away. */
  offer: boolean;
  onStart(): void;
  onCancel(): void;
  onDismiss(): void;
  onClear(): void;
}

const ICON = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

/** A calm, non-blocking notice about recognizing text in scanned pages. Renders nothing when idle. */
export function ScanBanner({ status, offer, onStart, onCancel, onDismiss, onClear }: Props) {
  if (status.kind === "idle" && !offer) return null;

  if (status.kind === "preparing" || status.kind === "running") {
    const percent = Math.round(status.fraction * 100);
    return (
      <div className="gm-notice" role="status" data-kind="progress">
        <ScanText {...ICON} />
        <div className="gm-notice-body">
          <span>
            {status.kind === "preparing"
              ? "Checking pages…"
              : `Recognizing text… ${Math.min(status.done + 1, status.total)} of ${status.total} pages`}
          </span>
          <progress
            max={100}
            value={percent}
            aria-label="Text recognition progress"
            aria-valuetext={`${percent} percent`}
          />
          <span className="gm-notice-hint">You can keep reading. Nearby pages come first.</span>
        </div>
        <button className="gm-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    );
  }

  if (status.kind === "done") {
    return (
      <div className="gm-notice" role="status" data-kind="done">
        <Check {...ICON} />
        <span className="gm-notice-body">
          Text recognized on {status.count} {status.count === 1 ? "page" : "pages"}. You can now
          search, select and highlight it.
        </span>
        <button className="gm-ghost" onClick={onClear}>
          Done
        </button>
      </div>
    );
  }

  if (status.kind === "nothing") {
    return (
      <div className="gm-notice" role="status">
        <Check {...ICON} />
        <span className="gm-notice-body">This document already has searchable text.</span>
        <button className="gm-ghost" onClick={onClear} aria-label="Dismiss">
          <X {...ICON} />
        </button>
      </div>
    );
  }

  if (status.kind === "error") {
    return (
      <div className="gm-notice" role="alert" data-kind="error">
        <ScanText {...ICON} />
        <span className="gm-notice-body">{status.message}</span>
        <button className="gm-ghost" onClick={onStart}>
          Try again
        </button>
        <button className="gm-ghost" onClick={onClear} aria-label="Dismiss">
          <X {...ICON} />
        </button>
      </div>
    );
  }

  return (
    <div className="gm-notice" role="status" data-kind="offer">
      <ScanText {...ICON} />
      <span className="gm-notice-body">This document looks scanned. Make it searchable?</span>
      <button className="gm-primary" onClick={onStart}>
        Recognize text
      </button>
      <button className="gm-ghost" onClick={onDismiss} aria-label="Dismiss">
        <X {...ICON} />
      </button>
    </div>
  );
}
