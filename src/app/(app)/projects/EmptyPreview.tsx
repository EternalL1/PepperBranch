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
      <p className="notice" role="note">
        <span>
          <strong>Sample projects.</strong> So you can try every screen, these come from the designs and you see them as Ben. Changes aren’t saved yet: your own
          projects arrive with the database.{' '}
          <button className="link" type="button" aria-pressed={showEmpty} onClick={() => setShowEmpty((v) => !v)}>
            {showEmpty ? 'Show the sample projects' : 'See what a new account sees'}
          </button>
        </span>
      </p>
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
