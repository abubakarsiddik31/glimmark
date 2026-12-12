import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props {
  title: string;
  onClose(): void;
  children: ReactNode;
  /** Narrower or wider body. */
  size?: "small" | "medium";
}

/**
 * A modal dialog on the browser's own `<dialog>`: focus is held inside, the page behind is
 * inert, Escape closes it, and focus goes back to where it was.
 */
export function Dialog({ title, onClose, children, size = "small" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    // Put the cursor in the field that wants it (React's autoFocus runs before the dialog is open).
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      if (dialog.open) dialog.close();
      opener?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="gm-dialog"
      data-size={size}
      aria-labelledby={titleId}
      // Escape: let the app decide, so state stays in step with what is on screen.
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) close.current();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header className="gm-dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button className="gm-ghost" onClick={() => close.current()} aria-label="Close">
          <X size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>
      <div className="gm-dialog-body">{children}</div>
    </dialog>
  );
}
