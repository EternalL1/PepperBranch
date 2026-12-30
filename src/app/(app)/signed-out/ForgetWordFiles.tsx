'use client';

import { useEffect } from 'react';
import { WORD_CACHE } from '../projects/[project]/[doc]/wordFile';
import { forgetUnsaved } from '../projects/[project]/[doc]/write/[draft]/saver';

/**
 * On sign-out, removes the papers' parts kept in this browser: lab computers
 * are shared. With `unsaved`, words that never reached vDocs too. Not when you
 * were signed out for being away: signing in again brings those back.
 */
export function ForgetWordFiles({ unsaved = false }: { unsaved?: boolean }) {
  useEffect(() => {
    if (typeof caches !== 'undefined') void caches.delete(WORD_CACHE);
    if (unsaved) forgetUnsaved();
  }, [unsaved]);
  return null;
}
