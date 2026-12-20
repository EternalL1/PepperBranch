'use client';

import { useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/app/EmptyState';

/**
 * Demo only: swaps the sample projects for what a brand-new account sees.
 * With the database, an empty list is simply the real state, and "Load the
 * sample projects" copies them into your account.
 */
export function EmptyPreview({ children }: { children: ReactNode }) {
  const [showEmpty, setShowEmpty] = useState(false);
  return (
    <>
      <section className="card sample-note" role="note" aria-label="Sample projects">
        <span className="icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
            <circle cx="11" cy="6.75" r="1.35" fill="currentColor" />
            <path d="M11 10v6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </span>
        <p>
          <strong>Sample projects.</strong> So you can try every screen, these come from the designs and you see them as Ben. Changes aren’t saved yet: your own
          projects arrive with the database.
        </p>
        <button className="btn small" type="button" aria-pressed={showEmpty} onClick={() => setShowEmpty((v) => !v)}>
          {showEmpty ? 'Show the sample projects' : 'See what a new account sees'}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </section>
      {showEmpty ? (
        <section className="card">
          <EmptyState
            icon="projects"
            title="No projects yet"
            actions={
              <button className="btn primary" type="button" onClick={() => setShowEmpty(false)}>
                Load the sample projects
              </button>
            }
          >
            When someone in your group sends you an invite link, their project shows up here. Until then, try PepperBranch with the sample projects.
          </EmptyState>
        </section>
      ) : (
        children
      )}
    </>
  );
}
