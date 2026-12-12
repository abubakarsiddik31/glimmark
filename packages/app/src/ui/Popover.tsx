import { Check, ChevronDown } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

interface PopoverProps {
  label: string;
  icon?: ReactNode;
  text?: string;
  pressed?: boolean;
  align?: "start" | "end";
  className?: string;
  /** Show the small arrow beside the label. On by default. */
  caret?: boolean;
  /** The content is a form or free-form panel rather than a list of menu items. */
  panel?: boolean;
  children(close: (restoreFocus?: boolean) => void): ReactNode;
}

const ITEMS =
  '[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled), [role="menuitemradio"]:not(:disabled)';
const FOCUSABLE =
  'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]';
const EDGE = 8;

/**
 * A button that opens a small menu. It works from the keyboard (arrows, Home, End, Escape), keeps
 * itself on screen near the edges, and hands focus back to its button when it closes.
 */
export function Popover({
  label,
  icon,
  text,
  pressed,
  align = "start",
  className = "",
  caret = true,
  panel = false,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  /** Focus goes back to the button after the menu closes, unless the reader clicked elsewhere. */
  const [restore, setRestore] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    setRestore(restoreFocus);
  }, []);

  useEffect(() => {
    if (!open && restore) trigger.current?.focus();
  }, [open, restore]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, close]);

  // Keep the menu inside the window, then put focus in it.
  useLayoutEffect(() => {
    const el = menu.current;
    if (!open || !el) return;
    el.style.transform = "";
    el.style.maxHeight = "";
    delete el.dataset.flip;
    let rect = el.getBoundingClientRect();
    const anchor = trigger.current?.getBoundingClientRect();
    // Not enough room below the button but more above it: open upwards.
    if (anchor && rect.bottom > window.innerHeight - EDGE) {
      const below = window.innerHeight - anchor.bottom;
      if (anchor.top > below) {
        el.dataset.flip = "up";
        rect = el.getBoundingClientRect();
      }
    }
    let dx = 0;
    if (rect.right > window.innerWidth - EDGE) dx = window.innerWidth - EDGE - rect.right;
    if (rect.left + dx < EDGE) dx = EDGE - rect.left;
    if (dx) el.style.transform = `translateX(${Math.round(dx)}px)`;
    const room = el.dataset.flip ? rect.bottom - EDGE : window.innerHeight - rect.top - EDGE;
    el.style.maxHeight = `${Math.max(160, Math.min(room, window.innerHeight - 2 * EDGE))}px`;
    el.querySelector<HTMLElement>(panel ? FOCUSABLE : ITEMS)?.focus({ preventScroll: true });
  }, [open, panel]);

  function onMenuKey(e: KeyboardEvent) {
    if (e.key === "Tab") return close(false);
    if (panel) return;
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>(ITEMS) ?? []);
    if (items.length === 0) return;
    const at = items.indexOf(document.activeElement as HTMLElement);
    let next: number | undefined;
    if (e.key === "ArrowDown") next = (at + 1) % items.length;
    else if (e.key === "ArrowUp") next = (at - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next === undefined) return;
    e.preventDefault();
    items[next]!.focus();
  }

  return (
    <div ref={box} className={`gm-pop ${className}`}>
      <button
        ref={trigger}
        className="gm-ghost gm-tool"
        aria-haspopup={panel ? "true" : "menu"}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-pressed={pressed}
        aria-label={label}
        title={label}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {icon}
        {text && <span className="gm-tool-text">{text}</span>}
        {caret && <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />}
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          className="gm-menu"
          role={panel ? "group" : "menu"}
          aria-label={label}
          data-align={align}
          onKeyDown={onMenuKey}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  children: ReactNode;
  icon?: ReactNode;
  checked?: boolean;
  /** One choice out of several (a radio), rather than an independent switch. */
  radio?: boolean;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  onClick(): void;
}

export function MenuItem({
  children,
  icon,
  checked,
  radio,
  shortcut,
  disabled,
  danger,
  onClick,
}: MenuItemProps) {
  return (
    <button
      className="gm-menu-item"
      data-danger={danger || undefined}
      role={checked === undefined ? "menuitem" : radio ? "menuitemradio" : "menuitemcheckbox"}
      aria-checked={checked}
      disabled={disabled}
      tabIndex={-1}
      onClick={onClick}
    >
      <span className="gm-menu-icon">
        {checked ? <Check size={16} strokeWidth={2} aria-hidden="true" /> : icon}
      </span>
      <span className="gm-menu-label">{children}</span>
      {shortcut && <kbd>{shortcut}</kbd>}
    </button>
  );
}

export function MenuSeparator() {
  return <hr className="gm-menu-sep" role="separator" />;
}
