import { Link } from 'react-router-dom';
import { EmptyState } from '../ui/EmptyState';

/** Any address the app does not know lands here instead of silently showing the home page. */
export default function NotFoundPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <EmptyState heading title="Page not found" mood="think">
        <p>That address does not lead anywhere. It may have been moved or typed wrongly.</p>
        <Link to="/" className="btn-line mt-4">
          Back to events
        </Link>
      </EmptyState>
    </main>
  );
}
