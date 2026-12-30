import type { JSX } from 'react';
import type { BorrowRequestStatus } from '../types/request';

interface BadgeMeta {
  label: string;
  badgeClass: string;
}

const STATUS_BADGE_MAP: Record<BorrowRequestStatus, BadgeMeta> = {
  pending: { label: 'Pending', badgeClass: 'badge-gold' },
  approved: { label: 'Approved', badgeClass: 'badge-green' },
  borrowing: { label: 'Borrowing', badgeClass: 'badge-green' },
  return_submitted: { label: 'Return Pending', badgeClass: 'badge-gold' },
  returned: { label: 'Returned', badgeClass: 'badge-muted' },
  rejected: { label: 'Rejected', badgeClass: 'badge-maroon' },
  cancelled: { label: 'Cancelled', badgeClass: 'badge-muted' },
};

export interface StatusBadgeProps {
  status: BorrowRequestStatus | string;
  className?: string;
}

/**
 * Renders a semantic status indicator pill for borrow request states.
 */
export function StatusBadge({ status, className }: StatusBadgeProps): JSX.Element {
  const mapped = STATUS_BADGE_MAP[status as BorrowRequestStatus];
  const label = mapped ? mapped.label : status;
  const badgeClass = mapped ? mapped.badgeClass : 'badge-muted';
  const classes = ['badge', badgeClass, className].filter(Boolean).join(' ');

  return <span className={classes}>{label}</span>;
}
