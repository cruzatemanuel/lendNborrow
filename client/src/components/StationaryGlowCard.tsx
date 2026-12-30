import type { JSX, ReactNode } from 'react';
import { useCardGlow } from '../hooks/useCardGlow';

export interface StationaryGlowCardProps {
  id?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Renders a stationary glow surface (cursor spotlight without 3D tilt).
 * Calling useCardGlow here ensures the ref binds cleanly for async-mounted sections and empty states.
 */
export function StationaryGlowCard({
  id,
  className,
  children,
}: StationaryGlowCardProps): JSX.Element {
  const ref = useCardGlow<HTMLDivElement>({ tilt: false });
  const classes = ['card-glow-stationary', className].filter(Boolean).join(' ');

  return (
    <div id={id} ref={ref} className={classes}>
      {children}
    </div>
  );
}
