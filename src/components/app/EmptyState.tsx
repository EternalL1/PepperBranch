import type { ReactNode } from 'react';

/*
 * When a list has nothing in it yet (design/app.css, .empty): an icon, what
 * goes here, and the one thing to do next.
 */
const icons = {
  projects: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M12 11v5M9.5 13.5h5" />
    </>
  ),
  documents: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M12 12v6M9 15h6" />
    </>
  ),
  reviews: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </>
  ),
};

export function EmptyState({ icon, title, children, actions }: { icon: keyof typeof icons; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="empty">
      <span className="icon" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {icons[icon]}
        </svg>
      </span>
      <h2>{title}</h2>
      <p>{children}</p>
      {actions && <div className="btn-row">{actions}</div>}
    </div>
  );
}
