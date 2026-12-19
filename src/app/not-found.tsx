import Link from 'next/link';
import { Oops } from '@/components/app/Oops';
import { PlainBar } from '@/components/app/PlainBar';
import './(app)/app.css';

/*
 * Every 404: a wrong address, or a project you're not in. One message for
 * both (design/error.html), so the page never reveals which projects exist.
 */
export default function NotFound() {
  return (
    <div className="app">
      <PlainBar />
      <Oops
        icon="missing"
        title="We can’t find this page"
        actions={
          <Link className="btn primary" href="/projects">
            Go to your projects
          </Link>
        }
      >
        It may have moved, or you may not be a member of this project. If someone shared it with you, ask them for an invite link.
      </Oops>
    </div>
  );
}
