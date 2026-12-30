import { useEffect, useRef, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { ProfileUpdatePayload } from '../types/auth';

/**
 * Authenticated student profile page supporting first-time Google OAuth completion
 * (?first_time=1) and college/contact updates.
 */
export function ProfilePage(): JSX.Element {
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const isFirstTime = searchParams.get('first_time') === '1';

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [studentNumber, setStudentNumber] = useState(user?.student_number ?? '');
  const [college, setCollege] = useState(user?.college ?? '');
  const [campus, setCampus] = useState(user?.campus || 'Alangilan');
  const [contact, setContact] = useState(user?.contact ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.title = 'Student Profile — lendNborrow';
    return () => {
      if (redirectTimerRef.current !== null) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name ?? '');
    setStudentNumber(user.student_number ?? '');
    setCollege(user.college ?? '');
    setCampus(user.campus || 'Alangilan');
    setContact(user.contact ?? '');
  }, [user]);

  const hasExistingFullName = Boolean(user?.full_name);
  const hasExistingStudentNumber = Boolean(user?.student_number);
  const isVerified = user?.verification_status === 'active';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSaving(true);

    const payload: ProfileUpdatePayload = {
      college,
      campus: campus.trim(),
      contact: contact.trim(),
    };

    if (!hasExistingFullName && fullName.trim()) {
      payload.full_name = fullName.trim();
    }
    if (!hasExistingStudentNumber && studentNumber.trim()) {
      payload.student_number = studentNumber.trim();
    }

    try {
      await updateProfile(payload);
      showToast('Profile saved.', 'success');
      setSaving(false);

      if (isFirstTime) {
        redirectTimerRef.current = setTimeout(() => {
          navigate('/dashboard');
        }, 600);
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message ? err.message : 'Failed to update profile.';
      setError(message);
      setSaving(false);
    }
  };

  return (
    <div className="auth-container auth-container-md">
      <div className="auth-header-split">
        <div>
          <h1 className="page-title">Student Profile</h1>
          <p className="page-subtitle">Update your university contact and college information</p>
        </div>
        <span
          id="verification-badge"
          className={`badge ${isVerified ? 'badge-green' : 'badge-gold'}`}
        >
          {isVerified ? 'Verified' : 'Pending Confirmation'}
        </span>
      </div>

      {isFirstTime && (
        <div id="first-time-notice" className="alert alert-notice">
          Please enter your student number and college to complete your profile before listing or
          borrowing items.
        </div>
      )}

      {error && (
        <div id="error-alert" className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form id="profile-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="form-group">
          <label htmlFor="email">Institutional GSuite Email</label>
          <input
            type="email"
            id="email"
            readOnly
            className="input-readonly"
            value={user?.email ?? ''}
          />
          <div className="form-help">Linked to your BatStateU account and cannot be changed</div>
        </div>

        <div className="form-group">
          <label htmlFor="full_name">Full Name</label>
          <input
            type="text"
            id="full_name"
            readOnly={hasExistingFullName}
            className={hasExistingFullName ? 'input-readonly' : undefined}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="student_number">Student Number / SR-Code</label>
            <input
              type="text"
              id="student_number"
              readOnly={hasExistingStudentNumber}
              required={!hasExistingStudentNumber}
              placeholder={hasExistingStudentNumber ? undefined : 'e.g. 22-00000'}
              className={hasExistingStudentNumber ? 'input-readonly' : undefined}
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
              readOnly
              className="input-readonly"
              value={campus}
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
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
