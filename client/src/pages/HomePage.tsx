import { useEffect, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth';
import { itemsApi } from '../api/items';
import { ItemCard } from '../components/ItemCard';
import { ALANGILAN_COLLEGES, ITEM_CATEGORIES } from '../constants/catalog';
import type { Item } from '../types/item';

interface AuthorProfile {
  name: string;
  role: string;
  initials: string;
  photoSrc: string;
  facebookUrl: string;
  email: string;
}

const PROJECT_AUTHORS: readonly AuthorProfile[] = [
  {
    name: 'Emanuel Cruzat',
    role: 'Full-Stack',
    initials: 'EC',
    photoSrc: '/assets/author-emanuel.png',
    facebookUrl: 'https://www.facebook.com/cruzatemanuel',
    email: '24-08768@g.batstate-u.edu.ph',
  },
  {
    name: 'Lance Pria',
    role: 'Software QA Engineer',
    initials: 'LP',
    photoSrc: '/assets/author-lance.png',
    facebookUrl: 'https://www.facebook.com/lance.pria.3',
    email: '24-01380@g.batstate-u.edu.ph',
  },
  {
    name: 'Mikayla Banaag',
    role: 'Frontend & UI/UX',
    initials: 'MB',
    photoSrc: '/assets/author-mikayla.jpg',
    facebookUrl: 'https://www.facebook.com/ylaqs',
    email: '24-03255@g.batstate-u.edu.ph',
  },
];

function AuthorCard({ author }: { author: AuthorProfile }): JSX.Element {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <article className="author-card">
      <div className="author-header">
        <div className="author-photo-box">
          {!imageFailed ? (
            <img
              src={author.photoSrc}
              alt={author.name}
              className="author-photo"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div className="author-photo-fallback" aria-hidden="true">
              {author.initials}
            </div>
          )}
        </div>
        <div className="author-meta">
          <h3 className="author-name">{author.name}</h3>
          <p className="author-role">{author.role}</p>
        </div>
      </div>
      <div className="author-contacts">
        <a
          href={author.facebookUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="author-contact-link"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="author-icon"
            aria-hidden="true"
          >
            <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
          </svg>
          <span>Facebook Profile</span>
        </a>
        <a href={`mailto:${author.email}`} className="author-contact-link">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="author-icon"
            aria-hidden="true"
          >
            <rect width="20" height="16" x="2" y="4" rx="2" />
            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
          </svg>
          <span>{author.email}</span>
        </a>
      </div>
    </article>
  );
}

/**
 * Public landing page with hero, quick search utility panel, guidelines,
 * available campus listings preview, and project authors.
 */
export function HomePage(): JSX.Element {
  const navigate = useNavigate();

  const [quickQuery, setQuickQuery] = useState('');
  const [quickCategory, setQuickCategory] = useState('All');
  const [quickCollege, setQuickCollege] = useState('All');

  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState(false);

  useEffect(() => {
    document.title = 'lendNborrow — BatStateU Alangilan Item Lending & Borrowing';
    let active = true;

    itemsApi
      .getItems({ status: 'available', limit: 4 })
      .then((result) => {
        if (active) {
          setItems(result.items ?? []);
        }
      })
      .catch(() => {
        if (active) {
          setItems([]);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    authApi
      .getAuthConfig()
      .then((config) => {
        if (active && config?.googleAuthEnabled) {
          setGoogleAuthEnabled(true);
        }
      })
      .catch(() => {
        // Ignore auth config errors on public landing page
      });

    return () => {
      active = false;
    };
  }, []);

  const handleQuickSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    const trimmed = quickQuery.trim();
    if (trimmed) params.set('q', trimmed);
    if (quickCategory && quickCategory !== 'All') params.set('category', quickCategory);
    if (quickCollege && quickCollege !== 'All') params.set('college', quickCollege);

    const qs = params.toString();
    navigate(`/browse${qs ? `?${qs}` : ''}`);
  };

  const handleGoogleSignIn = async () => {
    try {
      const url = await authApi.getGoogleAuthUrl();
      if (url) {
        window.location.href = url;
      }
    } catch {
      // Ignore Google start failure
    }
  };

  return (
    <>
      <section className="landing-hero" aria-labelledby="landing-heading">
        <div className="landing-copy">
          <h1 id="landing-heading">
            <span>Share</span> academic gear. <span>Save</span> across campus.
          </h1>
          <p className="landing-description">
            Find calculators, drafting tools, laboratory instruments, and course references listed by
            students across Alangilan colleges, or list your own items for campus pickup.
          </p>

          <div className="landing-actions">
            <Link to="/browse" className="btn btn-maroon">
              Browse Catalog
            </Link>
            <Link to="/listings/new" className="btn btn-outline">
              List an Item
            </Link>
          </div>

          <p className="landing-note">
            Requires an official <code>@g.batstate-u.edu.ph</code> email ·{' '}
            <Link to="/signup" id="btn-signup-landing">
              Create account
            </Link>
            {googleAuthEnabled && (
              <>
                {' · '}
                <a
                  id="btn-google-landing"
                  href="#google"
                  onClick={(event) => {
                    event.preventDefault();
                    void handleGoogleSignIn();
                  }}
                >
                  <span>Sign in with Google</span>
                </a>
              </>
            )}
          </p>
        </div>

        <div className="landing-utility-panel">
          <h2 className="landing-utility-title">Find an item on campus</h2>
          <p className="landing-utility-sub">Filter listings by keyword, category, or college</p>
          <form id="quick-search-form" onSubmit={handleQuickSearch}>
            <div className="form-group">
              <label htmlFor="quick-q">Keyword or item name</label>
              <input
                type="text"
                id="quick-q"
                placeholder="Calculator, T-square, multimeter"
                value={quickQuery}
                onChange={(event) => setQuickQuery(event.target.value)}
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="quick-category">Category</label>
                <select
                  id="quick-category"
                  value={quickCategory}
                  onChange={(event) => setQuickCategory(event.target.value)}
                >
                  <option value="All">All Categories</option>
                  {ITEM_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="quick-college">College</label>
                <select
                  id="quick-college"
                  value={quickCollege}
                  onChange={(event) => setQuickCollege(event.target.value)}
                >
                  <option value="All">All Colleges</option>
                  {ALANGILAN_COLLEGES.map((college) => (
                    <option key={college} value={college}>
                      {college}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-maroon btn-block">
              Search Listings
            </button>
          </form>
        </div>
      </section>

      <section className="section-block" aria-label="How campus lending works">
        <div className="guidelines-grid">
          <div className="guideline-card">
            <span className="guideline-step">Step 1</span>
            <h3>Verify University Email</h3>
            <p>
              Register and confirm your <code>@g.batstate-u.edu.ph</code> email address to activate
              your student profile.
            </p>
          </div>
          <div className="guideline-card">
            <span className="guideline-step">Step 2</span>
            <h3>Browse or List Items</h3>
            <p>
              Filter available items by category and college, or post tools and books with your
              preferred pickup spot.
            </p>
          </div>
          <div className="guideline-card">
            <span className="guideline-step">Step 3</span>
            <h3>Request &amp; Handover</h3>
            <p>
              Select your pickup and return dates. Once approved by the owner, meet on campus to
              confirm handover.
            </p>
          </div>
          <div className="guideline-card">
            <span className="guideline-step">Step 4</span>
            <h3>Return &amp; Confirm</h3>
            <p>
              Submit the return by the due date. The owner inspects the item condition and restores
              it to the catalog.
            </p>
          </div>
        </div>
      </section>

      <section className="section-block" aria-labelledby="recent-heading">
        <div className="card-header-row">
          <div>
            <h2 id="recent-heading" className="section-title">
              Available Campus Listings
            </h2>
          </div>
          <Link to="/browse" className="link-action">
            View Full Catalog
          </Link>
        </div>

        {loading && (
          <div id="landing-loading" className="loading-box" role="status">
            <div className="spinner" aria-hidden="true" />
            <p>Loading available listings...</p>
          </div>
        )}

        {!loading && items.length === 0 && (
          <div id="landing-empty" className="empty-state">
            <h3>No items listed yet</h3>
            <p>Post the first item for your college so other students can request to borrow it.</p>
            <div className="empty-state-actions">
              <Link to="/listings/new" className="btn btn-maroon btn-sm">
                List an Item
              </Link>
              <Link to="/browse" className="btn btn-outline btn-sm">
                Open Catalog
              </Link>
            </div>
          </div>
        )}

        {!loading && items.length > 0 && (
          <div id="landing-items-grid" className="catalog-grid">
            {items.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      <section className="section-block authors-section" aria-labelledby="authors-heading">
        <div className="card-header-row">
          <div>
            <h2 id="authors-heading" className="section-title">
              Project Authors
            </h2>
          </div>
        </div>

        <div className="authors-grid">
          {PROJECT_AUTHORS.map((author) => (
            <AuthorCard key={author.email} author={author} />
          ))}
        </div>
      </section>
    </>
  );
}
