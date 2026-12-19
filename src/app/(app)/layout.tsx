import { Toaster } from '@/components/app/Toaster';
import './app.css';

/** The signed-in app: every screen inside shares the mockups' components (app.css), scoped to this wrapper. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      {children}
      <Toaster />
    </div>
  );
}
