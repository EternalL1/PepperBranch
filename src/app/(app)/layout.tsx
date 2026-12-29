import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Toaster } from '@/components/app/Toaster';
import { Tutorial } from '@/components/app/Tutorial';
import './app.css';

// Private screens: nothing here belongs in search results.
export const metadata: Metadata = { robots: { index: false } };

/** The signed-in app: every screen inside shares the mockups' components (app.css), scoped to this wrapper. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      {children}
      <Toaster />
      {/* Reads the address, so it waits for it. */}
      <Suspense>
        <Tutorial />
      </Suspense>
    </div>
  );
}
