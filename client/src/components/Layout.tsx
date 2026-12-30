import type { JSX, ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';

export interface LayoutProps {
  children?: ReactNode;
}

/**
 * Shared application shell rendering the skip link, persistent sidebar,
 * BatStateU campus header banner, and main content outlet.
 */
export function Layout({ children }: LayoutProps): JSX.Element {
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <Sidebar />

      <main id="main-content" className="main-content" tabIndex={-1}>
        <div
          className="page-top-header"
          id="page-top-header"
          role="region"
          aria-label="University campus header"
        >
          <img
            src="/assets/BSU-header.jpg"
            alt="BatStateU Alangilan STEER Hub building"
            className="page-top-header-img"
          />
          <div className="page-top-header-overlay" aria-hidden="true" />
          <div className="page-top-header-content">
            <div className="page-top-header-identity">
              <span className="page-top-header-title">Batangas State University</span>
              <span className="page-top-header-sub">
                The National Engineering University · Alangilan Campus
              </span>
            </div>
          </div>
        </div>

        {children ?? <Outlet />}
      </main>
    </div>
  );
}
