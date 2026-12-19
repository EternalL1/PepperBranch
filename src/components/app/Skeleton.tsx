/*
 * Placeholders the shape of a page, shown for the moment a page reads its
 * address (the project or document in the URL). Shaped like the real layout,
 * so nothing jumps when the content arrives.
 */

/** A page heading and its one-line description. */
export function HeadSkeleton() {
  return (
    <div className="page-head" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-3">
        <span className="skel w-64 max-w-full" style={{ height: 30 }} />
        <span className="skel w-96 max-w-full" />
      </div>
    </div>
  );
}

/** A heading, then a card of rows. */
export function PageSkeleton() {
  return (
    <>
      <HeadSkeleton />
      <div className="card card-b flex flex-col gap-4" aria-hidden="true">
        {[60, 45, 52].map((w) => (
          <span key={w} className="skel" style={{ width: `${w}%` }} />
        ))}
      </div>
    </>
  );
}

/** The document tabs, without their links yet. */
export function TabsSkeleton() {
  return (
    <div className="tabs" aria-hidden="true">
      <span className="inline-flex h-[34px] items-center px-4 text-muted">My draft</span>
      <span className="inline-flex h-[34px] items-center px-4 text-muted">History</span>
    </div>
  );
}

/** The grid of project cards (design/projects.html, "Loading"). */
export function ProjectsSkeleton() {
  return (
    <ul className="grid-projects" aria-busy="true" aria-label="Loading your projects">
      {[0, 1, 2].map((n) => (
        <li key={n} className="card proj" aria-hidden="true">
          <span className="skel" style={{ height: 112, borderRadius: 'var(--radius-sm)' }} />
          <span className="skel w-1/2" style={{ height: 20 }} />
          <span className="skel w-4/5" />
        </li>
      ))}
    </ul>
  );
}
