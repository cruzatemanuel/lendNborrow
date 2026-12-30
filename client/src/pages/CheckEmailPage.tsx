import { useEffect } from 'react';
import type { JSX } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

/**
 * Post-registration verification instructions displaying the registered ?email=... address.
 */
export function CheckEmailPage(): JSX.Element {
  const [searchParams] = useSearchParams();
  const email = searchParams.get('email') || 'your-email@g.batstate-u.edu.ph';

  useEffect(() => {
    document.title = 'Confirm Your Email — lendNborrow';
  }, []);

  return (
    <div className="auth-container">
      <div className="auth-header">
        <h1 className="page-title">Confirm Your University Email</h1>
        <p className="page-subtitle">
          A verification link has been sent to your BatStateU GSuite inbox:
        </p>
      </div>

      <div className="email-highlight-box">
        <span id="display-email">{email}</span>
      </div>

      <div className="steps-box">
        <p className="steps-box-title">Next steps:</p>
        <ol className="steps-list">
          <li>Open your BatStateU Google Workspace inbox.</li>
          <li>Follow the confirmation link sent by lendNborrow.</li>
          <li>Sign in to begin listing or borrowing items.</li>
        </ol>
      </div>

      <Link to="/signin" className="btn btn-maroon btn-block">
        Go to Sign In
      </Link>
    </div>
  );
}
