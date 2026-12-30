import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const MAX_TILT_DEG = 7;

export interface UseCardGlowOptions {
  tilt?: boolean;
}

function queryMediaMatch(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(query).matches;
}

/**
 * Binds cursor-tracking radial spotlight (--mouse-x, --mouse-y) and optional 3D tilt
 * to a card element matching [data-glow-card] / [data-tilt-card] rules in styles.css.
 */
export function useCardGlow<T extends HTMLElement>(
  options: UseCardGlowOptions = {}
): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const tilt = Boolean(options.tilt);

  useEffect(() => {
    const card = ref.current;
    if (!card) return;

    card.setAttribute('data-glow-card', '');
    if (tilt) {
      card.setAttribute('data-tilt-card', '');
    } else {
      card.removeAttribute('data-tilt-card');
    }

    const hitTarget = tilt
      ? (card.closest<HTMLElement>('.card-tilt-wrap') ?? card)
      : card;

    let rafId = 0;
    let lastClientX = 0;
    let lastClientY = 0;

    const applyFrame = () => {
      rafId = 0;
      const rect = hitTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const localX = lastClientX - rect.left;
      const localY = lastClientY - rect.top;

      card.style.setProperty('--mouse-x', `${localX.toFixed(1)}px`);
      card.style.setProperty('--mouse-y', `${localY.toFixed(1)}px`);

      if (tilt && !queryMediaMatch('(prefers-reduced-motion: reduce)')) {
        const normX = Math.max(-0.5, Math.min(0.5, localX / rect.width - 0.5));
        const normY = Math.max(-0.5, Math.min(0.5, localY / rect.height - 0.5));

        const rotateX = -normY * MAX_TILT_DEG * 2;
        const rotateY = normX * MAX_TILT_DEG * 2;
        const shadowX = -normX * 16;
        const shadowY = 14 - normY * 12;

        card.style.setProperty('--rotate-x', `${rotateX.toFixed(2)}deg`);
        card.style.setProperty('--rotate-y', `${rotateY.toFixed(2)}deg`);
        card.style.setProperty('--shadow-x', `${shadowX.toFixed(1)}px`);
        card.style.setProperty('--shadow-y', `${shadowY.toFixed(1)}px`);
      }
    };

    const onMouseEnter = (event: MouseEvent) => {
      if (queryMediaMatch('(hover: none) and (pointer: coarse)')) return;
      lastClientX = event.clientX;
      lastClientY = event.clientY;
      if (tilt && !queryMediaMatch('(prefers-reduced-motion: reduce)')) {
        card.classList.add('is-tilting');
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      applyFrame();
    };

    const onMouseMove = (event: MouseEvent) => {
      if (queryMediaMatch('(hover: none) and (pointer: coarse)')) return;
      lastClientX = event.clientX;
      lastClientY = event.clientY;
      if (
        tilt &&
        !queryMediaMatch('(prefers-reduced-motion: reduce)') &&
        !card.classList.contains('is-tilting')
      ) {
        card.classList.add('is-tilting');
      }
      if (!rafId) {
        rafId = requestAnimationFrame(applyFrame);
      }
    };

    const onMouseLeave = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (tilt) {
        card.classList.remove('is-tilting');
        card.style.setProperty('--rotate-x', '0deg');
        card.style.setProperty('--rotate-y', '0deg');
        card.style.setProperty('--shadow-x', '0px');
        card.style.setProperty('--shadow-y', '14px');
      }
    };

    hitTarget.addEventListener('mouseenter', onMouseEnter, { passive: true });
    hitTarget.addEventListener('mousemove', onMouseMove, { passive: true });
    hitTarget.addEventListener('mouseleave', onMouseLeave, { passive: true });

    return () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      hitTarget.removeEventListener('mouseenter', onMouseEnter);
      hitTarget.removeEventListener('mousemove', onMouseMove);
      hitTarget.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [tilt]);

  return ref;
}
