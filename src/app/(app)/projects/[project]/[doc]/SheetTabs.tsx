'use client';

import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';

/** A workbook's sheets as tabs under the table, as in Excel. One sheet needs no tabs. */
export function SheetTabs({ tabs, start = 0, children }: { tabs: { id: string; name: string; note?: string }[]; start?: number; children: ReactNode[] }) {
  const [at, setAt] = useState(start);
  const id = useId();
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (at + step + tabs.length) % tabs.length;
    setAt(next);
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus();
  }
  if (tabs.length < 2) return children;
  return (
    <>
      {children.map((panel, i) => (
        <div key={tabs[i].id} role="tabpanel" id={`${id}-${i}`} aria-labelledby={`${id}-tab-${i}`} hidden={i !== at}>
          {panel}
        </div>
      ))}
      <div className="sheet-tabs" role="tablist" aria-label="Sheets" onKeyDown={onKeyDown}>
        {tabs.map((t, i) => (
          <button key={t.id} type="button" role="tab" id={`${id}-tab-${i}`} aria-controls={`${id}-${i}`} aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}>
            {t.name}
            {t.note && <span className="chip">{t.note}</span>}
          </button>
        ))}
      </div>
    </>
  );
}
