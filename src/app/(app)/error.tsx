'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Oops } from '@/components/app/Oops';

/** Anything unexpected inside the app (design/error.html, "Something went wrong"). Try again re-fetches the page. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Oops
      icon="broken"
      title="Something went wrong"
      actions={
        <>
          <button className="btn primary" type="button" onClick={() => retry()}>
            Try again
          </button>
          <Link className="btn" href="/projects">
            Go to your projects
          </Link>
        </>
      }
    >
      We couldn’t load this page. Your drafts are saved, so nothing is lost. Try again in a moment.
    </Oops>
  );
}
