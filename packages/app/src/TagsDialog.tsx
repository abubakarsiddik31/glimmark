import { useId, useState } from "react";
import { cleanTags } from "./libraryModel";
import { Dialog } from "./ui/Dialog";

interface Props {
  name: string;
  tags: string[];
  /** Tags used elsewhere in the library, offered as suggestions. */
  known: string[];
  onSubmit(tags: string[]): void;
  onCancel(): void;
}

/** Edit a document's tags, typed as a comma-separated list. */
export function TagsDialog({ name, tags, known, onSubmit, onCancel }: Props) {
  const [value, setValue] = useState(tags.join(", "));
  const fieldId = useId();
  const current = cleanTags(value).map((t) => t.toLocaleLowerCase());
  const suggestions = known.filter((t) => !current.includes(t.toLocaleLowerCase()));

  return (
    <Dialog title={`Tags for “${name}”`} onClose={onCancel}>
      <form
        className="gm-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(cleanTags(value));
        }}
      >
        <label htmlFor={fieldId}>Tags</label>
        <input
          id={fieldId}
          data-autofocus
          value={value}
          placeholder="work, to read"
          onChange={(e) => setValue(e.target.value)}
        />
        <p className="gm-field-hint">
          Separate tags with commas. Leave it empty to remove them all.
        </p>
        {suggestions.length > 0 && (
          <div className="gm-tag-suggestions" aria-label="Tags you already use">
            {suggestions.slice(0, 12).map((t) => (
              <button
                key={t}
                type="button"
                className="gm-tag"
                onClick={() => setValue(value.trim() ? `${value.replace(/,\s*$/, "")}, ${t}` : t)}
              >
                + {t}
              </button>
            ))}
          </div>
        )}
        <div className="gm-dialog-actions">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="gm-primary">
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
