import { useEffect, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth';
import { isBatStateUEmail } from '../utils/validation';

/**
 * Student registration page enforcing @g.batstate-u.edu.ph email and Alangilan college selection.
 */
export function SignUpPage(): JSX.Element {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [college, setCollege] = useState('');
  const [campus] = useState('Alangilan');
  const [contact, setContact] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Create Account — lendNborrow';
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!isBatStateUEmail(trimmedEmail)) {
      setError(
        'Registration requires an official BatStateU GSuite email (@g.batstate-u.edu.ph).'
      );
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);

    try {
      await authApi.register({
        email: trimmedEmail,
        password,
        full_name: fullName.trim(),
        student_number: studentNumber.trim(),
        college,
        campus: campus.trim(),
        contact: contact.trim(),
      });

      navigate(`/check-email?email=${encodeURIComponent(trimmedEmail)}`);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Registration failed. Please try again.';
      setError(message);
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-container auth-container-md">
      <div className="auth-header">
        <h1 className="page-title">Create Student Account</h1>
        <p className="page-subtitle">Register with your BatStateU Alangilan student details</p>
      </div>

      {error && (
        <div id="error-alert" className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form id="signup-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="form-group">
          <label htmlFor="email">BatStateU GSuite Email *</label>
          <input
            type="email"
            id="email"
            required
            placeholder="sr-code@g.batstate-u.edu.ph"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <div className="form-help">
            Must end with @g.batstate-u.edu.ph. A verification link will be sent to this address.
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="password">Password *</label>
            <input
              type="password"
              id="password"
              required
              minLength={6}
              placeholder="At least 6 characters"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="confirm-password">Confirm Password *</label>
            <input
              type="password"
              id="confirm-password"
              required
              minLength={6}
              placeholder="Re-enter password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="full_name">Full Name *</label>
          <input
            type="text"
            id="full_name"
            required
            placeholder="Enter your full name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="student_number">Student Number / SR-Code *</label>
            <input
              type="text"
              id="student_number"
              required
              placeholder="e.g. 22-00000"
              value={studentNumber}
              onChange={(event) => setStudentNumber(event.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="college">College *</label>
            <select
              id="college"
              required
              value={college}
              onChange={(event) => setCollege(event.target.value)}
            >
              <option value="">Select College</option>
              <option value="CICS">CICS (College of Informatics and Computing Sciences)</option>
              <option value="COE">COE (College of Engineering)</option>
              <option value="CET">CET (College of Engineering Technology)</option>
              <option value="CAFAD">CAFAD (College of Architecture, Fine Arts, and Design)</option>
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="campus">Campus</label>
            <input
              type="text"
              id="campus"
              value={campus}
              required
              readOnly
              className="input-readonly"
            />
          </div>
          <div className="form-group">
            <label htmlFor="contact">Contact Number</label>
            <input
              type="text"
              id="contact"
              placeholder="09XXXXXXXXX"
              value={contact}
              onChange={(event) => setContact(event.target.value)}
            />
          </div>
        </div>

        <button
          type="submit"
          id="submit-btn"
          className="btn btn-maroon btn-block"
          disabled={submitting}
        >
          {submitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <div className="auth-footer">
        Already have an account? <Link to="/signin">Sign in</Link>
      </div>
    </div>
  );
}
