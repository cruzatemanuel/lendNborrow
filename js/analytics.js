// ========================================================
// lendNborrow: Analytics Service & Visualizations
// Renders personal summary stats and the two campus charts:
// 1. Top Items by Category
// 2. Borrowing Activity by College
// ========================================================

import { api } from './api.js';

let categoriesChartInstance = null;
let collegesChartInstance = null;

// Category colors aligned with .badge-category[data-category="..."] in css/styles.css
const CATEGORY_COLORS = {
  'Electronics & Gadgets': '#1D4ED8',
  'Drafting & Art Supplies': '#8B1E24',
  'Academic & Engineering': '#8B1E24',
  'Books & Reviewers': '#9A5B13',
  'Sports & Recreation': '#16794B',
  'Sports': '#16794B',
  'Clothing': '#6D28D9',
  'Event & Media Gear': '#0F766E',
  'Lab & Workshops': '#0F766E',
  'Lab & Workshop': '#0F766E',
  'Other': '#475569'
};

// College colors (lighter pastel tones to distinguish from category colors):
// CICS (Light Blue), COE (Light Red), CET (Light Yellow), CAFAD (Light Green)
const COLLEGE_COLORS = {
  CICS: '#60A5FA',
  COE: '#F87171',
  CET: '#FDE047',
  CAFAD: '#4ADE80'
};

const COLLEGE_BORDER_COLORS = {
  CICS: '#3B82F6',
  COE: '#EF4444',
  CET: '#EAB308',
  CAFAD: '#22C55E'
};

function getCategoryColor(categoryName) {
  return CATEGORY_COLORS[categoryName] || CATEGORY_COLORS.Other;
}

function getCollegeColor(collegeName) {
  const key = String(collegeName || '').trim().toUpperCase();
  return COLLEGE_COLORS[key] || '#94A3B8';
}

function getCollegeBorderColor(collegeName) {
  const key = String(collegeName || '').trim().toUpperCase();
  return COLLEGE_BORDER_COLORS[key] || '#64748B';
}

export async function getMyAnalytics() {
  return await api.get('/analytics/me');
}

export async function getCommunityAnalytics() {
  return await api.get('/analytics/community');
}

const MAX_TILT_DEG = 7;

/**
 * Attaches lightweight mousemove/mouseleave listeners to [data-glow-card] surfaces:
 * - Updates --mouse-x and --mouse-y via requestAnimationFrame for the 220px radial spotlight.
 * - On [data-tilt-card] surfaces (KPI cards & Analytics chart cards), computes normalized
 *   cursor offsets (-0.5 to +0.5) to drive 3D directional tilt (--rotate-x, --rotate-y)
 *   and dynamic shadow parallax (--shadow-x, --shadow-y), resetting smoothly on mouseleave.
 */
export function initDashboardCardGlow(root = document) {
  const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointerMq = window.matchMedia('(hover: none) and (pointer: coarse)');

  const cards = root.querySelectorAll('[data-glow-card]');
  cards.forEach((card) => {
    if (card.dataset.glowBound === '1') return;
    card.dataset.glowBound = '1';

    const isTiltCard = card.hasAttribute('data-tilt-card');
    const hitTarget = isTiltCard ? (card.closest('.card-tilt-wrap') || card) : card;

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

      if (isTiltCard && !reducedMotionMq.matches) {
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

    const onMouseEnter = (event) => {
      if (coarsePointerMq.matches) return;
      lastClientX = event.clientX;
      lastClientY = event.clientY;
      if (isTiltCard && !reducedMotionMq.matches) {
        card.classList.add('is-tilting');
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      applyFrame();
    };

    const onMouseMove = (event) => {
      if (coarsePointerMq.matches) return;
      lastClientX = event.clientX;
      lastClientY = event.clientY;
      if (isTiltCard && !reducedMotionMq.matches && !card.classList.contains('is-tilting')) {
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
      if (isTiltCard) {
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
  });
}

/**
 * Updates the 4 personal dashboard summary cards.
 */
export function renderStatCards(stats = {}) {
  const activeEl = document.getElementById('stat-active-listings');
  const borrowingEl = document.getElementById('stat-items-borrowing');
  const pendingEl = document.getElementById('stat-pending-requests');
  const returnedEl = document.getElementById('stat-completed-returns');

  if (activeEl) activeEl.textContent = stats.activeListings ?? 0;
  if (borrowingEl) borrowingEl.textContent = stats.itemsBorrowing ?? 0;
  if (pendingEl) pendingEl.textContent = stats.pendingRequests ?? 0;
  if (returnedEl) returnedEl.textContent = stats.completedReturns ?? 0;
}

/**
 * Renders recent activity items in the activity sidebar.
 */
export function renderActivityFeed(container, activities = []) {
  if (!container) return;
  container.replaceChildren();

  if (!activities || activities.length === 0) {
    const emptyP = document.createElement('p');
    emptyP.className = 'form-help';
    emptyP.textContent = 'No lending or borrowing activity recorded yet';
    container.appendChild(emptyP);
    return;
  }

  activities.forEach(act => {
    const itemDiv = document.createElement('div');
    itemDiv.className = 'activity-item';

    const descSpan = document.createElement('span');
    const itemTitle = act.item?.title || 'an item';

    let actionText = '';
    switch (act.status) {
      case 'pending':
        actionText = `Request submitted for "${itemTitle}"`;
        break;
      case 'approved':
        actionText = `Request approved for "${itemTitle}"`;
        break;
      case 'borrowing':
        actionText = `Handover confirmed: "${itemTitle}" is out on loan`;
        break;
      case 'return_submitted':
        actionText = `Return initiated for "${itemTitle}"`;
        break;
      case 'returned':
        actionText = `Return confirmed for "${itemTitle}"`;
        break;
      case 'rejected':
        actionText = `Request declined for "${itemTitle}"`;
        break;
      case 'cancelled':
        actionText = `Request cancelled for "${itemTitle}"`;
        break;
      default:
        actionText = `Status updated on "${itemTitle}": ${act.status}`;
    }

    descSpan.textContent = actionText;
    itemDiv.appendChild(descSpan);

    const timeSpan = document.createElement('span');
    timeSpan.className = 'activity-time';
    const date = new Date(act.updated_at || act.created_at);
    timeSpan.textContent = date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    itemDiv.appendChild(timeSpan);

    container.appendChild(itemDiv);
  });
}

/**
 * Helper to show or clear an empty-state message inside a chart wrapper.
 */
function setChartEmptyState(canvasEl, message) {
  if (!canvasEl || !canvasEl.parentElement) return;
  const wrapper = canvasEl.parentElement;

  const existingMsg = wrapper.querySelector('.chart-empty');
  if (existingMsg) existingMsg.remove();

  if (message) {
    canvasEl.classList.add('hidden');
    const emptyEl = document.createElement('p');
    emptyEl.className = 'chart-empty';
    emptyEl.textContent = message;
    wrapper.appendChild(emptyEl);
  } else {
    canvasEl.classList.remove('hidden');
  }
}

/**
 * Initializes the two community analytics charts from live Supabase data:
 * 1. Top Items by Category
 * 2. Borrowing Activity by College
 */
export function initCommunityCharts(data = {}) {
  const categoryCanvas = document.getElementById('chart-categories');
  const collegeCanvas = document.getElementById('chart-colleges');

  if (categoriesChartInstance) {
    categoriesChartInstance.destroy();
    categoriesChartInstance = null;
  }
  if (collegesChartInstance) {
    collegesChartInstance.destroy();
    collegesChartInstance = null;
  }

  const topCategories = Array.isArray(data.topCategories) ? data.topCategories : [];
  const collegeActivity = Array.isArray(data.collegeActivity) ? data.collegeActivity : [];

  // 1. Top Items by Category
  if (categoryCanvas) {
    if (topCategories.length === 0) {
      setChartEmptyState(categoryCanvas, 'No items listed yet. Category counts will appear once listings are posted.');
    } else if (typeof Chart === 'undefined') {
      setChartEmptyState(categoryCanvas, 'Chart visualization library could not be loaded.');
    } else {
      setChartEmptyState(categoryCanvas, null);
      const labels = topCategories.map(c => c.name);
      const counts = topCategories.map(c => c.count);
      const colors = labels.map(getCategoryColor);

      categoriesChartInstance = new Chart(categoryCanvas, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data: counts,
            backgroundColor: colors,
            borderWidth: 2,
            borderColor: '#FFFFFF'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                color: '#5E554A',
                boxWidth: 10,
                padding: 12,
                font: {
                  family: "'DM Sans', -apple-system, sans-serif",
                  size: 12
                }
              }
            }
          }
        }
      });
    }
  }

  // 2. Borrowing Activity by College
  if (collegeCanvas) {
    if (collegeActivity.length === 0) {
      setChartEmptyState(collegeCanvas, 'No borrowing transactions recorded across colleges yet.');
    } else if (typeof Chart === 'undefined') {
      setChartEmptyState(collegeCanvas, 'Chart visualization library could not be loaded.');
    } else {
      setChartEmptyState(collegeCanvas, null);
      const labels = collegeActivity.map(c => c.college);
      const counts = collegeActivity.map(c => c.count);
      const colors = labels.map(getCollegeColor);
      const borderColors = labels.map(getCollegeBorderColor);

      collegesChartInstance = new Chart(collegeCanvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Borrow requests',
            data: counts,
            backgroundColor: colors,
            borderColor: borderColors,
            borderWidth: 1,
            borderRadius: 4,
            maxBarThickness: 40
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              grid: {
                display: false
              },
              ticks: {
                color: '#7B7266',
                font: {
                  family: "'IBM Plex Mono', ui-monospace, monospace",
                  size: 11
                }
              }
            },
            y: {
              beginAtZero: true,
              border: {
                display: false
              },
              grid: {
                color: 'rgba(31, 27, 22, 0.06)'
              },
              ticks: {
                precision: 0,
                color: '#7B7266',
                font: {
                  family: "'IBM Plex Mono', ui-monospace, monospace",
                  size: 11
                }
              }
            }
          },
          plugins: {
            legend: { display: false }
          }
        }
      });
    }
  }
}
