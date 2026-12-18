import Link from 'next/link';

// Holding page until sign-in is built (Step 3), so the landing page's links never 404.
export default function SignIn() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
      <p className="text-muted">Signing in isn&apos;t ready yet. It&apos;s the next part being built.</p>
      <Link href="/">Back to the home page</Link>
    </main>
  );
}
