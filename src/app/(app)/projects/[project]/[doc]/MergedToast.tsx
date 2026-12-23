'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { toast } from '@/components/app/Toaster';

/** Says a merge worked: merging lands here with ?merged=, which then goes, so a reload doesn't say it again. */
export function MergedToast() {
  const path = usePathname();
  const merged = useSearchParams().has('merged');
  const toasted = useRef(false);
  useEffect(() => {
    if (!merged || toasted.current) return;
    toasted.current = true;
    toast('Merged into the main document');
    window.history.replaceState(null, '', path);
  }, [merged, path]);
  return null;
}
