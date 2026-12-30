import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { itemsApi } from '../api/items';
import { ItemCard } from '../components/ItemCard';
import { ALANGILAN_COLLEGES, ITEM_CATEGORIES } from '../constants/catalog';
import type { Item } from '../types/item';

const PAGE_LIMIT = 12;

/**
 * Public catalog browse page syncing search, category, college, status, sort,
 * and pagination controls with URL query parameters.
 */
export function BrowsePage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();

  const qParam = searchParams.get('q') ?? '';
  const categoryParam = searchParams.get('category') || 'All';
  const collegeParam = searchParams.get('college') || 'All';
  const statusParam = searchParams.get('status') || 'available';
  const sortParam = searchParams.get('sort') || 'newest';
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const currentPage = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const [searchDraft, setSearchDraft] = useState(qParam);
  const lastCommittedQRef = useRef(qParam.trim());
  const [items, setItems] = useState<Item[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Browse Catalog — lendNborrow';
  }, []);

  useEffect(() => {
    if (qParam === lastCommittedQRef.current) return;
    lastCommittedQRef.current = qParam;
    setSearchDraft(qParam);
  }, [qParam]);

  const updateQueryParams = useCallback(
    (updates: {
      q?: string;
      category?: string;
      college?: string;
      status?: string;
      sort?: string;
      page?: number;
    }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);

          if (updates.q !== undefined) {
            const trimmed = updates.q.trim();
            if (trimmed) next.set('q', trimmed);
            else next.delete('q');
          }

          if (updates.category !== undefined) {
            if (updates.category && updates.category !== 'All') {
              next.set('category', updates.category);
            } else {
              next.delete('category');
            }
          }

          if (updates.college !== undefined) {
            if (updates.college && updates.college !== 'All') {
              next.set('college', updates.college);
            } else {
              next.delete('college');
            }
          }

          if (updates.status !== undefined) {
            if (updates.status && updates.status !== 'available') {
              next.set('status', updates.status);
            } else {
              next.delete('status');
            }
          }

          if (updates.sort !== undefined) {
            if (updates.sort && updates.sort !== 'newest') {
              next.set('sort', updates.sort);
            } else {
              next.delete('sort');
            }
          }

          if (updates.page !== undefined) {
            if (updates.page > 1) {
              next.set('page', String(updates.page));
            } else {
              next.delete('page');
            }
          }

          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Debounce keyword input into URL query param ?q=...
  useEffect(() => {
    const trimmedDraft = searchDraft.trim();
    const trimmedParam = qParam.trim();
    if (trimmedDraft === trimmedParam) return;

    const timer = setTimeout(() => {
      lastCommittedQRef.current = trimmedDraft;
      updateQueryParams({ q: trimmedDraft, page: 1 });
    }, 300);

    return () => clearTimeout(timer);
  }, [searchDraft, qParam, updateQueryParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMessage(null);

    itemsApi
      .getItems({
        q: qParam.trim(),
        category: categoryParam,
        college: collegeParam,
        sort: sortParam,
        status: statusParam,
        page: currentPage,
        limit: PAGE_LIMIT,
      })
      .then((result) => {
        if (!active) return;
        setItems(result.items ?? []);
        setTotalPages(result.pagination?.totalPages || 1);
      })
      .catch((err) => {
        if (!active) return;
        setItems([]);
        setTotalPages(1);
        setErrorMessage(
          err instanceof Error && err.message
            ? err.message
            : 'Please check your connection and try again.'
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [qParam, categoryParam, collegeParam, statusParam, sortParam, currentPage]);

  const hasActiveFilters =
    qParam.trim() !== '' ||
    categoryParam !== 'All' ||
    collegeParam !== 'All' ||
    statusParam !== 'available';

  const handleResetFilters = () => {
    lastCommittedQRef.current = '';
    setSearchDraft('');
    setSearchParams({}, { replace: true });
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages) return;
    updateQueryParams({ page: nextPage });
    document.querySelector('.main-content')?.scrollTo?.({ top: 0, behavior: 'smooth' });
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const categoryOptions = ['All', ...ITEM_CATEGORIES];

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Browse Campus Catalog</h1>
          <p className="page-subtitle">
            Search calculators, drafting tools, lab equipment, and books by category or college
          </p>
        </div>
        <div className="page-actions">
          <Link to="/listings/new" className="btn btn-maroon">
            List an Item
          </Link>
        </div>
      </div>

      <div className="card section-block">
        <div className="card-body-compact">
          <div className="filter-bar">
            <div className="filter-search">
              <input
                type="text"
                id="search-input"
                placeholder="Search calculators, tools, or books"
                aria-label="Search items"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
              />
            </div>
            <div className="filter-select">
              <select
                id="college-select"
                aria-label="Filter by college"
                value={collegeParam}
                onChange={(event) =>
                  updateQueryParams({ college: event.target.value, page: 1 })
                }
              >
                <option value="All">All Colleges</option>
                {ALANGILAN_COLLEGES.map((college) => (
                  <option key={college} value={college}>
                    {college}
                  </option>
                ))}
              </select>
            </div>
            <div className="filter-select">
              <select
                id="status-select"
                aria-label="Filter by availability"
                value={statusParam}
                onChange={(event) =>
                  updateQueryParams({ status: event.target.value, page: 1 })
                }
              >
                <option value="available">Available Only</option>
                <option value="all">All Statuses</option>
              </select>
            </div>
            <div className="filter-select">
              <select
                id="sort-select"
                aria-label="Sort items"
                value={sortParam}
                onChange={(event) =>
                  updateQueryParams({ sort: event.target.value, page: 1 })
                }
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="title_asc">Title (A-Z)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="category-pills" id="category-pills">
        {categoryOptions.map((category) => {
          const isActive = categoryParam === category;
          return (
            <button
              key={category}
              type="button"
              className={`category-pill${isActive ? ' active' : ''}`}
              aria-pressed={isActive}
              onClick={() => updateQueryParams({ category, page: 1 })}
            >
              {category === 'All' ? 'All Categories' : category}
            </button>
          );
        })}
      </div>

      {loading && (
        <div id="loading-state" className="loading-box" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading campus listings...</p>
        </div>
      )}

      {!loading && (errorMessage || items.length === 0) && (
        <div id="empty-state" className="empty-state">
          <h3 id="empty-heading">
            {errorMessage
              ? 'Unable to load catalog'
              : hasActiveFilters
                ? 'No matching items found'
                : 'No items listed yet'}
          </h3>
          <p id="empty-desc">
            {errorMessage
              ? errorMessage
              : hasActiveFilters
                ? 'No listings match your current search or filter criteria.'
                : 'Post the first item for your college so fellow students can borrow it.'}
          </p>
          <div className="empty-state-actions">
            <Link to="/listings/new" className="btn btn-maroon btn-sm">
              List an Item
            </Link>
            <button
              type="button"
              id="reset-filters-btn"
              className="btn btn-outline btn-sm"
              onClick={handleResetFilters}
            >
              Reset Filters
            </button>
          </div>
        </div>
      )}

      {!loading && !errorMessage && items.length > 0 && (
        <>
          <div className="catalog-grid" id="items-grid">
            {items.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>

          {totalPages > 1 && (
            <div id="pagination-controls" className="pagination-bar">
              <button
                type="button"
                id="prev-page-btn"
                className="btn btn-outline btn-sm"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
              >
                Previous
              </button>
              <span id="page-info" className="page-info-text">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                id="next-page-btn"
                className="btn btn-outline btn-sm"
                disabled={currentPage >= totalPages}
                onClick={() => handlePageChange(currentPage + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
