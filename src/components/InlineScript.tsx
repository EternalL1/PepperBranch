'use client';

/*
 * An inline script that runs while the HTML is parsed, before the first paint.
 * React warns when it renders a <script> on the client (where it would never
 * run anyway), so the client copy is marked text/plain (Next's guide,
 * "Preventing flash before hydration").
 */
export function InlineScript({ html }: { html: string }) {
  return <script type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;
}
