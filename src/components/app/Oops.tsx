import type { ReactNode } from 'react';

/*
 * When a page can't be shown (design/error.html): an icon, what happened in
 * plain words, and the way forward. Used by the expired invite and sign-in
 * link, the 404 and the error boundary.
 */
const icons = {
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
      <path d="m3 3 18 18" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  missing: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5M8.5 11h5" />
    </>
  ),
  broken: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5h.01" />
    </>
  ),
};

export function OopsIcon({ name }: { name: keyof typeof icons }) {
  return (
    <span className="icon" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {icons[name]}
      </svg>
    </span>
  );
}

export function Oops({ icon, title, children, actions }: { icon: keyof typeof icons; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <main className="auth oops">
      <OopsIcon name={icon} />
      <div>
        <h1>{title}</h1>
        <p className="lede">{children}</p>
      </div>
      <div className="btn-row">{actions}</div>
    </main>
  );
}
