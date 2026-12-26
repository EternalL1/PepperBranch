'use client';

import { type FormEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LoadingCard } from '@/components/app/BusyScreen';

/**
 * Opens the draft in Google Docs or Sheets in a new tab. Copying it into your
 * Drive takes a while, and the new tab would stay blank until Google answers,
 * so this page opens that tab itself and shows the loading card in it. The form
 * still does the work: without the tab (a blocked pop-up), it opens its own.
 */
export function OpenInGoogle({ ids, google, copied, className }: { ids: Record<'project' | 'document' | 'draft', string>; google: string; copied: boolean; className: string }) {
  // The new tab's body, not the tab: once Google's page is in it, asking the
  // tab for its document throws.
  const [body, setBody] = useState<HTMLElement | null>(null);
  // Clicked with cmd or ctrl, the browser opens a tab of its own; another from here would wait forever.
  const ownTab = useRef(false);

  function open(e: FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    form.target = '_blank';
    if (ownTab.current) return;
    // A name of its own each time, so a copy you already have open is left alone.
    const name = `google-${Date.now()}`;
    const opened = window.open('', name);
    if (!opened) return;
    form.target = name;
    // Google's page has no business with this one. Only once the form is on its
    // way, though: Safari can't find the tab by name after this, and opens another.
    setTimeout(() => (opened.opener = null));
    const page = opened.document;
    page.title = `Opening in ${google}…`;
    page.documentElement.lang = 'en';
    page.documentElement.className = document.documentElement.className;
    if (document.documentElement.dataset.theme) page.documentElement.dataset.theme = document.documentElement.dataset.theme;
    const width = page.createElement('meta');
    width.name = 'viewport';
    width.content = 'width=device-width, initial-scale=1';
    page.head.append(width);
    // This page's styles, written in rather than linked: nothing to download on
    // a slow connection. Their addresses are relative to the file they came from.
    const style = page.createElement('style');
    style.textContent = [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText.replace(/url\("(?!data:)([^"]+)"\)/g, (_, url: string) => `url("${new URL(url, sheet.href ?? location.href)}")`)))
      .join('\n');
    page.head.append(style);
    setBody(page.body);
  }

  return (
    <form method="post" action="/google/open" target="_blank" onSubmit={open}>
      <input type="hidden" name="project" value={ids.project} />
      <input type="hidden" name="document" value={ids.document} />
      <input type="hidden" name="draft" value={ids.draft} />
      <button type="submit" className={className} onClick={(e) => (ownTab.current = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)}>
        Open in {google}
      </button>
      {body &&
        createPortal(
          <div className="upload-screen">
            <LoadingCard
              title={`Opening in ${google}`}
              steps={copied ? ['Opening your copy'] : ['Copying your draft to your Google Drive', `Opening it in ${google}`]}
              hint="This can take a minute on a slow connection."
            />
          </div>,
          body,
        )}
    </form>
  );
}
