import type { Metadata } from 'next';
import { Inter, Source_Serif_4 } from 'next/font/google';
import './globals.css';
import { InlineScript } from '@/components/InlineScript';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const sourceSerif = Source_Serif_4({ subsets: ['latin'], variable: '--font-source-serif' });

export const metadata: Metadata = {
  title: 'vDocs',
  description: 'vDocs brings your group’s changes together, like GitHub but for documents. Keep writing in Word or Google Docs.',
};

/*
 * Light unless you've chosen dark (the switch in the app's bar saves it here).
 * Runs before the first paint, so a dark page never flashes white, and every
 * page can still be prerendered: the choice never reaches the server.
 */
const THEME_SCRIPT = `try{if(localStorage.getItem('pb-theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets data-theme before React loads, so the attribute is expected to differ.
    <html lang="en" className={`${inter.variable} ${sourceSerif.variable}`} suppressHydrationWarning>
      <head>
        <InlineScript html={THEME_SCRIPT} />
      </head>
      <body>{children}</body>
    </html>
  );
}
