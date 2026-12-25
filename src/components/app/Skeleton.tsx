import { NewDocumentCard, NewProjectCard } from './Plus';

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

/** Words that haven't arrived, in the line they will take up. */
function Words({ w }: { w: number | string }) {
  return <span className="skel words" style={{ width: w }} />;
}

/** The grid of project cards (design/projects.html, "Loading"), built like the real ones in projects/page.tsx. */
export function ProjectsSkeleton() {
  return (
    <ul className="grid-projects pointer-events-none" aria-busy="true" aria-label="Loading your projects">
      <li className="card proj new-card" aria-hidden="true">
        <NewProjectCard />
      </li>
      {['52%', '38%'].map((w) => (
        <li key={w} className="card proj" aria-hidden="true">
          <div className="thumb">
            <div className="page">
              <i className="h" style={{ background: 'var(--line-strong)', opacity: 1 }} />
              <i />
              <i />
              <i />
              <i className="s" />
            </div>
          </div>
          <div className="tags">
            <span className="skel" style={{ width: 60, height: 24, borderRadius: 999 }} />
          </div>
          <div>
            <h2>
              <Words w={w} />
            </h2>
            <p />
          </div>
          <div className="foot">
            <span className="skel" style={{ width: 26, height: 26, borderRadius: '50%' }} />
            <span className="meta">
              <Words w={132} />
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One project on its Documents tab, built like the real one in ProjectTabs.tsx and DocCard.tsx. */
export function ProjectSkeleton() {
  return (
    <>
      <div className="page-head" aria-busy="true" aria-label="Loading the project">
        <div>
          <h1>
            <Words w={220} />
          </h1>
          <p className="lede" />
        </div>
      </div>
      <div className="tabs pointer-events-none" aria-hidden="true">
        <a aria-current="true">Documents</a>
        {[62, 74, 71].map((w) => (
          <a key={w}>
            <Words w={w} />
          </a>
        ))}
      </div>
      <div className="docs-panel pointer-events-none" aria-hidden="true">
        <div className="docs-h">
          <h2>Documents</h2>
        </div>
        <ul className="doc-grid">
          <li className="doc-card new-card">
            <NewDocumentCard />
          </li>
          {['72%', '56%'].map((w) => (
            <li key={w} className="doc-card">
              {/* Blank paper, which is also what a Word file shows until its first page is drawn. */}
              <div className="doc-thumb">
                <div className="doc-page" />
              </div>
              <div className="doc-foot">
                <span className="doc-name">
                  <Words w={w} />
                </span>
                <div className="doc-info" style={{ height: 32 }}>
                  <span className="skel" style={{ width: 18, height: 18, borderRadius: 4 }} />
                  <span className="meta">
                    <Words w={84} />
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
