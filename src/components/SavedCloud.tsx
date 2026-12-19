import { useId } from 'react';

/**
 * "Saved": a soft blue cloud, light to deep like the sky, with a white tick.
 * While saving, the tick is gone and the cloud is fainter. Decorative: the
 * word beside it says the state.
 */
export function SavedCloud({ saving = false, size = 20 }: { saving?: boolean; size?: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="flex-none transition-opacity duration-200" style={{ opacity: saving ? 0.5 : 1 }}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="3" y1="12" x2="21" y2="12">
          <stop offset="0" stopColor="#8ad3fb" />
          <stop offset="0.55" stopColor="#2a9bf5" />
          <stop offset="1" stopColor="#4c6cf0" />
        </linearGradient>
      </defs>
      {/* Three lobes, small, big, medium, on a flat base. */}
      <g fill={`url(#${id})`}>
        <circle cx="7.4" cy="14.6" r="3.9" />
        <circle cx="12.4" cy="11.2" r="6" />
        <circle cx="17" cy="14.3" r="4.2" />
        <rect x="7.4" y="12" width="9.6" height="6.5" />
      </g>
      {!saving && <path d="m9.7 14.2 1.8 1.8 3.4-3.4" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
