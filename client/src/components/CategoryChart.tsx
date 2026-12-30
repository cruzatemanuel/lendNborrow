import type { JSX } from 'react';
import { ArcElement, Chart as ChartJS, Legend, Tooltip } from 'chart.js';
import type { ChartData, ChartOptions } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import type { CategoryCount } from '../types/analytics';

ChartJS.register(ArcElement, Tooltip, Legend);

export const CATEGORY_COLORS: Record<string, string> = {
  'Electronics & Gadgets': '#1D4ED8',
  'Drafting & Art Supplies': '#8B1E24',
  'Academic & Engineering': '#8B1E24',
  'Books & Reviewers': '#9A5B13',
  'Sports & Recreation': '#16794B',
  Sports: '#16794B',
  Clothing: '#6D28D9',
  'Event & Media Gear': '#0F766E',
  'Lab & Workshops': '#0F766E',
  'Lab & Workshop': '#0F766E',
  Other: '#475569',
};

function getCategoryColor(categoryName: string): string {
  return CATEGORY_COLORS[categoryName] || CATEGORY_COLORS.Other;
}

const DOUGHNUT_OPTIONS: ChartOptions<'doughnut'> = {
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
          size: 12,
        },
      },
    },
  },
};

export interface CategoryChartProps {
  data: CategoryCount[];
}

/**
 * Renders the Top Items by Category doughnut chart or an empty-state message.
 */
export function CategoryChart({ data }: CategoryChartProps): JSX.Element {
  const items = Array.isArray(data) ? data : [];

  if (items.length === 0) {
    return (
      <p className="chart-empty">
        No items listed yet. Category counts will appear once listings are posted.
      </p>
    );
  }

  const chartData: ChartData<'doughnut'> = {
    labels: items.map((c) => c.name),
    datasets: [
      {
        data: items.map((c) => c.count),
        backgroundColor: items.map((c) => getCategoryColor(c.name)),
        borderWidth: 2,
        borderColor: '#FFFFFF',
      },
    ],
  };

  return <Doughnut data={chartData} options={DOUGHNUT_OPTIONS} />;
}
