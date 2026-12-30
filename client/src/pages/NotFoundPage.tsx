import { useEffect } from 'react';
import type { JSX } from 'react';
import { Link } from 'react-router-dom';

/**
 * 404 fallback page matching legacy 404.html.
 */
export function NotFoundPage(): JSX.Element {
  useEffect(() => {
    document.title = 'Page Not Found — lendNborrow';
  }, []);

  return (
    <div className="empty-state not-found-box">
      <h1 className="page-title">404 — Page Not Found</h1>
      <p>The page you requested does not exist or has been moved.</p>
      <div className="empty-state-actions">
        <Link to="/" className="btn btn-maroon btn-sm">
          Back to Home
        </Link>
        <Link to="/browse" className="btn btn-outline btn-sm">
          Browse Catalog
        </Link>
      </div>
    </div>
  );
}
