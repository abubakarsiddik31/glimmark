import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

interface PopoverProps {
  label: string;
  icon?: ReactNode;
  text?: string;
  pressed?: boolean;
  align?: "start" | "end";
  className?: string;
  children(close: () => void): ReactNode;
}

/** A button that opens a small menu. Closes on Escape, on an outside click, or when told to. */
export function Popover({
  label,
  icon,
  text,
  pressed,
  align = "start",
  className = "",
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={box} className={`gm-pop ${className}`}>
      <button
        className="gm-ghost gm-tool"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-pressed={pressed}
        aria-label={label}
        title={label}
        onClick={() => setOpen((o) => !o)}
      >
        {icon}
        {text && <span className="gm-tool-text">{text}</span>}
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && (
        <div className="gm-menu" role="menu" data-align={align}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  children: ReactNode;
  icon?: ReactNode;
  checked?: boolean;
  shortcut?: string;
  disabled?: boolean;
  onClick(): void;
}

export function MenuItem({ children, icon, checked, shortcut, disabled, onClick }: MenuItemProps) {
  return (
    <button
      className="gm-menu-item"
      role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={checked}
      disabled={disabled}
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
  return <hr className="gm-menu-sep" />;
}
