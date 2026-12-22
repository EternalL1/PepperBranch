import Link from 'next/link';
import { Orchid } from '@/components/Orchid';
import { ThemeToggle } from './ThemeToggle';

/** The bar for pages anyone can open (an invite, a 404): just the logo home, and the light/dark switch. */
export function PlainBar() {
  return (
    <header className="top">
      <Link className="brand" href="/" aria-label="vDocs home">
        <Orchid size={22} />
        <span>vDocs</span>
      </Link>
      <span className="flex-1" />
      <ThemeToggle />
    </header>
  );
}
