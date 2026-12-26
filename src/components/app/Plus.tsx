/** The + on the New project and New document cards. */
export function Plus() {
  return (
    <svg className="plus" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M12 4v16M4 12h16" />
    </svg>
  );
}

/* What's on the New project and New document cards; their placeholders (Skeleton.tsx) show the same. */

export function NewProjectCard() {
  return (
    <>
      <span className="thumb">
        <Plus />
      </span>
      <span className="about">
        <b>New project</b>
        <span className="meta">Start one and invite your group</span>
      </span>
    </>
  );
}

export function NewDocumentCard() {
  return (
    <>
      <span className="doc-thumb">
        <Plus />
      </span>
      <span className="doc-foot">
        <b>New document</b>
        <span className="meta">Upload a Word, Excel or text file</span>
      </span>
    </>
  );
}
