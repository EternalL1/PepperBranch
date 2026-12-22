'use client';

import { useEffect } from 'react';
import { WORD_CACHE } from '../projects/[project]/[doc]/wordFile';

/** On sign-out, removes the papers' parts kept in this browser: lab computers are shared. */
export function ForgetWordFiles() {
  useEffect(() => {
    if (typeof caches !== 'undefined') void caches.delete(WORD_CACHE);
  }, []);
  return null;
}
