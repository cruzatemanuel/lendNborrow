import type { JSX } from 'react';
import { Link } from 'react-router-dom';
import type { Item } from '../types/item';
import { formatPesoAmount, hasItemLiability } from '../utils/format';

export interface ItemCardProps {
  item: Item;
}

/**
 * Displays a catalog item summary card with category/status badges,
 * optional damage/liability fee notice, and link to the item detail page.
 */
export function ItemCard({ item }: ItemCardProps): JSX.Element {
  const rawStatus = String(item.status || 'available');
  const statusLabel = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
  const statusClass = item.status === 'available' ? 'badge-green' : 'badge-muted';
  const showLiability = hasItemLiability(item);
  const formattedAmount = showLiability ? formatPesoAmount(item.liability_amount) : null;
  const trimmedTerms =
    showLiability && item.liability_terms ? String(item.liability_terms).trim() : '';

  return (
    <div className="item-card">
      <div className="item-card-img">
        {item.image_url ? (
          <img src={item.image_url} alt={item.title} loading="lazy" />
        ) : (
          'No Photo'
        )}
      </div>

      <div className="item-card-body">
        <div className="item-badge-row">
          <span
            className="badge badge-category"
            data-category={item.category || 'Other'}
          >
            {item.category || 'General'}
          </span>
          <span className={`badge ${statusClass}`}>{statusLabel}</span>
        </div>

        <h3 className="item-card-title">{item.title}</h3>

        <div className="item-card-meta">
          <span>
            {item.owner?.college || 'Alangilan'} · {item.pickup_location || 'Campus'}
          </span>
          <span>
            Max {item.max_borrow_days} days · Condition: {item.condition}
          </span>
        </div>

        {showLiability && formattedAmount && (
          <div className="item-card-liability">
            <div className="item-card-liability-header">
              <span className="badge badge-liability">
                Damage / Liability Fee: {formattedAmount}
              </span>
            </div>
            {trimmedTerms && (
              <p className="item-card-liability-terms" title={trimmedTerms}>
                {trimmedTerms}
              </p>
            )}
          </div>
        )}

        <div className="item-card-footer">
          <Link to={`/items/${item.id}`} className="btn btn-outline btn-sm btn-block">
            View Item
          </Link>
        </div>
      </div>
    </div>
  );
}
