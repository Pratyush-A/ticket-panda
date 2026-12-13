import { Link } from 'react-router-dom';

/** Any address the app does not know lands here instead of silently showing the home page. */
export default function NotFoundPage() {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="mb-2 text-3xl font-bold">Page not found</h1>
      <p className="mb-6 text-muted">That address does not lead anywhere. It may have been moved or typed wrongly.</p>
      <Link to="/" className="inline-flex min-h-11 items-center font-semibold text-pine underline">
        Back to events
      </Link>
    </main>
  );
}
