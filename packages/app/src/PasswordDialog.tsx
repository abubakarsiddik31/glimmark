import { LockKeyhole } from "lucide-react";
import { useId, useState } from "react";
import { Dialog } from "./ui/Dialog";

interface Props {
  /** File name, so the reader knows which document is asking. */
  name: string;
  /** The last password was wrong. */
  retry: boolean;
  onSubmit(password: string): void;
  onCancel(): void;
}

/** Asks for the password of a protected PDF. The password is used once and never stored. */
export function PasswordDialog({ name, retry, onSubmit, onCancel }: Props) {
  const [value, setValue] = useState("");
  const fieldId = useId();
  const errorId = useId();

  return (
    <Dialog title="Password needed" onClose={onCancel}>
      <form
        className="gm-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (value) onSubmit(value);
        }}
      >
        <p className="gm-dialog-lead">
          <LockKeyhole size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>
            “{name}” is protected. Enter its password to open it. Glimmark doesn't keep the
            password.
          </span>
        </p>
        <label htmlFor={fieldId}>Password</label>
        <input
          id={fieldId}
          type="password"
          data-autofocus
          autoComplete="off"
          value={value}
          aria-invalid={retry || undefined}
          aria-describedby={retry ? errorId : undefined}
          onChange={(e) => setValue(e.target.value)}
        />
        {retry && (
          <p id={errorId} role="alert" className="gm-field-error">
            That password didn't work. Check it and try again.
          </p>
        )}
        <div className="gm-dialog-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="gm-primary" disabled={!value}>
            Open
          </button>
        </div>
      </form>
    </Dialog>
  );
}
