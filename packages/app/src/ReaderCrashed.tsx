interface Props {
  name: string;
  onRetry(): void;
  onBack(): void;
}

/** Shown in place of the reader when it hits an unexpected error. Highlights are already saved. */
export function ReaderCrashed({ name, onRetry, onBack }: Props) {
  return (
    <main className="gm-empty gm-boot-error" role="alert">
      <h1>This document stopped responding</h1>
      <p>
        Something went wrong while showing “{name}”. Your highlights are saved. Try again, or go
        back to your library.
      </p>
      <div className="gm-actions">
        <button className="gm-primary" onClick={onRetry}>
          Try again
        </button>
        <button onClick={onBack}>Back to library</button>
      </div>
    </main>
  );
}
