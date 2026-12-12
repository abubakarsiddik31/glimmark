import { useId, useState } from "react";
import { cleanName } from "./libraryModel";
import { Dialog } from "./ui/Dialog";

interface Props {
  name: string;
  onSubmit(name: string): void;
  onCancel(): void;
}

/** Rename a document in the library. The PDF file itself is never touched. */
export function RenameDialog({ name, onSubmit, onCancel }: Props) {
  const [value, setValue] = useState(name);
  const fieldId = useId();

  return (
    <Dialog title="Rename document" onClose={onCancel}>
      <form
        className="gm-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(cleanName(value, name));
        }}
      >
        <label htmlFor={fieldId}>Name</label>
        <input
          id={fieldId}
          data-autofocus
          value={value}
          maxLength={200}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setValue(e.target.value)}
        />
        <p className="gm-field-hint">Only changes the name shown in Glimmark.</p>
        <div className="gm-dialog-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="gm-primary" disabled={!value.trim()}>
            Rename
          </button>
        </div>
      </form>
    </Dialog>
  );
}
