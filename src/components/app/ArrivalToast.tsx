'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { toast } from './Toaster';

/** Says something worked on the page it lands you on, with ?<param>= in the address. That then goes, so a reload doesn't say it again. */
export function ArrivalToast({ param, text }: { param: string; text: string }) {
  const path = usePathname();
  const arrived = useSearchParams().has(param);
  const toasted = useRef(false);
  useEffect(() => {
    if (!arrived || toasted.current) return;
    toasted.current = true;
    toast(text);
    window.history.replaceState(null, '', path);
  }, [arrived, path, text]);
  return null;
}
