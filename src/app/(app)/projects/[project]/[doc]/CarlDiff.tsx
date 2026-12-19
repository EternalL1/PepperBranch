/** Carl's draft of the results, side by side with where it started. Shared by Submit for review and the owner's review. */
export function CarlDiff({ yours, locked = false }: { yours: boolean; locked?: boolean }) {
  return (
    <section className="card diff a3" aria-label="Changes side by side" data-locked={locked || undefined}>
      <div className="diff-cols">
        <div>
          <strong>Before</strong>
          <span className="meta">{yours ? 'The version your draft started from' : 'The version Carl started from'}</span>
        </div>
        <div>
          <strong>{yours ? 'Your draft' : 'Carl’s draft'}</strong>
          <span className="meta">Add the first results, today, 3:40 PM</span>
        </div>
      </div>
      <h2 className="diff-sec">Methodology</h2>
      <div className="diff-row same">
        <div>
          <span className="sign" aria-hidden="true" />
          <p className="doc">We surveyed 120 students.</p>
        </div>
        <div>
          <span className="sign" aria-hidden="true" />
          <p className="doc">We surveyed 120 students.</p>
        </div>
      </div>
      <h2 className="diff-sec">Results</h2>
      <div className="diff-row">
        <div>
          <span className="sign" aria-hidden="true">−</span>
          <p className="doc">
            <del>Results go here.</del>
          </p>
        </div>
        <div>
          <span className="sign" aria-hidden="true">+</span>
          <p className="doc">
            <ins className="author-ins">Most groups had lost work before.</ins>
          </p>
        </div>
      </div>
    </section>
  );
}
