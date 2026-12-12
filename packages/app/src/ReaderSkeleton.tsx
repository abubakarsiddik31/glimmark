/** Stand-in for the reader while its code loads, so opening a document never flashes blank. */
export function ReaderSkeleton({ title }: { title: string }) {
  return (
    <div className="gm-reader" aria-busy="true" aria-label={`Opening ${title}`}>
      <div className="gm-bar gm-bar-top">
        <span className="gm-doc-title">{title}</span>
      </div>
      <div className="gm-reader-body">
        <div className="gm-doc">
          <div className="gm-page gm-page-skeleton" style={{ width: 612, height: 792 }} />
        </div>
      </div>
    </div>
  );
}
