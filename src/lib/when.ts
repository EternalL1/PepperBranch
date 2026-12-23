/**
 * "Today, 2:10 PM", "Yesterday", "Monday", then "Dec 3", in the reader's time
 * zone (the server's own if it isn't known).
 */
export function when(iso: string, timeZone?: string, now = new Date()): string {
  const d = new Date(iso);
  // en-CA writes 2026-12-23, which reads back as midnight UTC: whole days, whatever the zone.
  const day = (x: Date) => Date.parse(x.toLocaleDateString('en-CA', { timeZone }));
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return `Today, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })}`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString('en-US', { weekday: 'long', timeZone });
  const year = (x: Date) => x.toLocaleDateString('en-US', { year: 'numeric', timeZone });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: year(d) === year(now) ? undefined : 'numeric', timeZone });
}
