import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function SvgIcon({
  children,
  className = 'sidebar-icon',
}: {
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

const Icons = {
  dashboard: (
    <SvgIcon>
      <rect x={3} y={3} width={7} height={7} rx={1} />
      <rect x={14} y={3} width={7} height={7} rx={1} />
      <rect x={14} y={14} width={7} height={7} rx={1} />
      <rect x={3} y={14} width={7} height={7} rx={1} />
    </SvgIcon>
  ),
  browse: (
    <SvgIcon>
      <circle cx={11} cy={11} r={8} />
      <path d="m21 21-4.35-4.35" />
    </SvgIcon>
  ),
  listings: (
    <SvgIcon>
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </SvgIcon>
  ),
  borrows: (
    <SvgIcon>
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect x={8} y={2} width={8} height={4} rx={1} />
      <path d="M9 14l2 2 4-4" />
    </SvgIcon>
  ),
  plus: (
    <SvgIcon>
      <circle cx={12} cy={12} r={9} />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </SvgIcon>
  ),
  profile: (
    <SvgIcon>
      <circle cx={12} cy={8} r={4} />
      <path d="M20 21a8 8 0 0 0-16 0" />
    </SvgIcon>
  ),
  signOut: (
    <SvgIcon>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1={21} y1={12} x2={9} y2={12} />
    </SvgIcon>
  ),
  signIn: (
    <SvgIcon>
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <polyline points="10 17 15 12 10 7" />
      <line x1={15} y1={12} x2={3} y2={12} />
    </SvgIcon>
  ),
  menu: (
    <SvgIcon className="mobile-menu-icon">
      <line x1={3} y1={6} x2={21} y2={6} />
      <line x1={3} y1={12} x2={21} y2={12} />
      <line x1={3} y1={18} x2={21} y2={18} />
    </SvgIcon>
  ),
  close: (
    <SvgIcon className="sidebar-close-icon">
      <line x1={18} y1={6} x2={6} y2={18} />
      <line x1={6} y1={6} x2={18} y2={18} />
    </SvgIcon>
  ),
};

function BrandLockup({ classPrefix }: { classPrefix: 'sidebar' | 'mobile' }): JSX.Element {
  return (
    <>
      <span className={`${classPrefix}-logo-wrap`}>
        <img src="/assets/logo.png" alt="lendNborrow logo" />
      </span>
      <span className={`${classPrefix}-brand-text`}>
        lend<span className="accent">N</span>borrow
      </span>
    </>
  );
}

function SectionLabel({ text }: { text: string }): JSX.Element {
  return (
    <div className="sidebar-section-label">
      <span>{text}</span>
    </div>
  );
}

function isRouteActive(pathname: string, target: string): boolean {
  const normalized = pathname.replace(/\.html$/, '');
  if (target === '/') {
    return normalized === '/' || normalized === '/index';
  }
  return normalized === target || normalized.startsWith(`${target}/`);
}

function isMobileViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(max-width: 768px)').matches;
}

/**
 * Persistent charcoal left-hand sidebar and responsive mobile drawer.
 */
export function Sidebar(): JSX.Element {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const drawerRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const openBtnRef = useRef<HTMLButtonElement | null>(null);

  const closeDrawer = useCallback(() => {
    setMobileOpen(false);
    const drawer = drawerRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    if (drawer && typeof drawer.hidePopover === 'function') {
      try {
        if (drawer.matches(':popover-open')) {
          drawer.hidePopover();
        }
      } catch {
        // Ignore in environments without popover support
      }
    }
  }, []);

  const openDrawer = useCallback(() => {
    if (!isMobileViewport()) return;
    setMobileOpen(true);
    const drawer = drawerRef.current as (HTMLDivElement & { showPopover?: () => void }) | null;
    if (drawer && typeof drawer.showPopover === 'function') {
      try {
        drawer.showPopover();
      } catch {
        // Ignore if already open or unsupported
      }
    }
    const scroller = scrollerRef.current;
    if (scroller && typeof scroller.scrollTo === 'function') {
      scroller.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    closeDrawer();
  }, [location.pathname, closeDrawer]);

  // Close on Escape and sync viewport changes
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && mobileOpen) {
        closeDrawer();
        openBtnRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return () => document.removeEventListener('keydown', onKeyDown);
    }

    const mobileMq = window.matchMedia('(max-width: 768px)');
    const onChange = (event: MediaQueryListEvent) => {
      if (!event.matches) {
        closeDrawer();
      }
    };
    mobileMq.addEventListener?.('change', onChange);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      mobileMq.removeEventListener?.('change', onChange);
    };
  }, [mobileOpen, closeDrawer]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      navigate('/signin');
    } finally {
      setSigningOut(false);
    }
  };

  const brandHref = user ? '/dashboard' : '/';
  const displayName =
    user?.full_name?.trim() || user?.email?.split('@')[0] || 'Student';
  const subText = user?.college
    ? `${user.college} · ${user.campus || 'Alangilan'}`
    : user?.email || 'BatStateU Student';

  const studentNavItems = [
    { to: '/dashboard', label: 'Dashboard', icon: Icons.dashboard },
    { to: '/browse', label: 'Browse Catalog', icon: Icons.browse },
    { to: '/my-listings', label: 'My Listings', icon: Icons.listings },
    { to: '/my-borrows', label: 'My Borrows', icon: Icons.borrows },
  ];

  const guestNavItems = [{ to: '/browse', label: 'Browse', icon: Icons.browse }];

  const navItems = user ? studentNavItems : guestNavItems;

  return (
    <>
      <header className="mobile-hdr" id="mobile-header">
        <button
          ref={openBtnRef}
          type="button"
          id="sidebar-open-btn"
          className="mobile-menu-btn"
          aria-label="Open menu"
          aria-expanded={mobileOpen}
          aria-controls="sidebar-drawer"
          onClick={openDrawer}
        >
          {Icons.menu}
        </button>

        <Link to={brandHref} className="mobile-brand">
          <BrandLockup classPrefix="mobile" />
        </Link>
      </header>

      <div
        ref={drawerRef}
        className="sidebar-drawer"
        id="sidebar-drawer"
        popover="manual"
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? 'true' : undefined}
        aria-label="Navigation menu"
        onClick={(event) => {
          if (
            isMobileViewport() &&
            sheetRef.current &&
            !sheetRef.current.contains(event.target as Node)
          ) {
            closeDrawer();
          }
        }}
      >
        <div ref={scrollerRef} className="sidebar-scroller">
          <aside ref={sheetRef} className="sidebar-sheet" aria-label="Sidebar">
            <div className="sidebar-brand-row">
              <Link to={brandHref} id="sidebar-brand-link" className="sidebar-brand">
                <BrandLockup classPrefix="sidebar" />
              </Link>

              <button
                type="button"
                id="sidebar-close-btn"
                className="sidebar-close-btn"
                aria-label="Close menu"
                onClick={() => {
                  closeDrawer();
                  openBtnRef.current?.focus();
                }}
              >
                {Icons.close}
              </button>
            </div>

            <nav className="sidebar-nav" aria-label="Primary">
              <SectionLabel text="Main Menu" />
              <ul className="sidebar-menu">
                {navItems.map((item) => {
                  const active = isRouteActive(location.pathname, item.to);
                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        className={`sidebar-link${active ? ' active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                        onClick={closeDrawer}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {user && (
              <div className="sidebar-action-section">
                <SectionLabel text="Quick Action" />
                <Link
                  to="/listing-form"
                  id="sidebar-list-btn"
                  className={`sidebar-cta-btn${
                    isRouteActive(location.pathname, '/listing-form') ? ' active' : ''
                  }`}
                  aria-current={
                    isRouteActive(location.pathname, '/listing-form') ? 'page' : undefined
                  }
                  onClick={closeDrawer}
                >
                  {Icons.plus}
                  <span>List an Item</span>
                </Link>
              </div>
            )}

            <div className="sidebar-footer">
              <nav className="sidebar-account-nav" aria-label="Account">
                <SectionLabel text="Account" />
                <ul className="sidebar-menu">
                  {user ? (
                    <li>
                      <Link
                        to="/profile"
                        className={`sidebar-link${
                          isRouteActive(location.pathname, '/profile') ? ' active' : ''
                        }`}
                        aria-current={
                          isRouteActive(location.pathname, '/profile') ? 'page' : undefined
                        }
                        onClick={closeDrawer}
                      >
                        {Icons.profile}
                        <span>Profile</span>
                      </Link>
                    </li>
                  ) : (
                    <li>
                      <Link
                        to="/signup"
                        className={`sidebar-link${
                          isRouteActive(location.pathname, '/signup') ? ' active' : ''
                        }`}
                        aria-current={
                          isRouteActive(location.pathname, '/signup') ? 'page' : undefined
                        }
                        onClick={closeDrawer}
                      >
                        {Icons.profile}
                        <span>Create Account</span>
                      </Link>
                    </li>
                  )}
                </ul>
              </nav>

              <div
                id="sidebar-auth-slot"
                className="sidebar-auth-slot"
                aria-live="polite"
              >
                {user ? (
                  <div className="sidebar-user-card">
                    <div className="sidebar-user-row">
                      <span className="sidebar-user-avatar" aria-hidden="true">
                        {displayName[0].toUpperCase()}
                      </span>
                      <div className="sidebar-user-meta">
                        <div className="sidebar-user-name">{displayName}</div>
                        <div className="sidebar-user-sub">{subText}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      id="sidebar-signout-btn"
                      className="sidebar-signout-btn"
                      disabled={signingOut}
                      onClick={() => void handleSignOut()}
                    >
                      {Icons.signOut}
                      <span>Sign Out</span>
                    </button>
                  </div>
                ) : (
                  <Link
                    to="/signin"
                    id="sidebar-signin-btn"
                    className="sidebar-signin-btn"
                    onClick={closeDrawer}
                  >
                    {Icons.signIn}
                    <span>Sign In</span>
                  </Link>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
