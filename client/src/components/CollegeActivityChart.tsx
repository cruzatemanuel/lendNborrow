import type { JSX } from 'react';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from 'chart.js';
import type { ChartData, ChartOptions } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import type { CollegeCount } from '../types/analytics';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export const COLLEGE_COLORS: Record<string, string> = {
  CICS: '#60A5FA',
  COE: '#F87171',
  CET: '#FDE047',
  CAFAD: '#4ADE80',
};

export const COLLEGE_BORDER_COLORS: Record<string, string> = {
  CICS: '#3B82F6',
  COE: '#EF4444',
  CET: '#EAB308',
  CAFAD: '#22C55E',
};

function getCollegeColor(collegeName: string): string {
  const key = String(collegeName || '').trim().toUpperCase();
  return COLLEGE_COLORS[key] || '#94A3B8';
}

function getCollegeBorderColor(collegeName: string): string {
  const key = String(collegeName || '').trim().toUpperCase();
  return COLLEGE_BORDER_COLORS[key] || '#64748B';
}

const BAR_OPTIONS: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  scales: {
    x: {
      grid: {
        display: false,
      },
      ticks: {
        color: '#7B7266',
        font: {
          family: "'IBM Plex Mono', ui-monospace, monospace",
          size: 11,
        },
      },
    },
    y: {
      beginAtZero: true,
      border: {
        display: false,
      },
      grid: {
        color: 'rgba(31, 27, 22, 0.06)',
      },
      ticks: {
        precision: 0,
        color: '#7B7266',
        font: {
          family: "'IBM Plex Mono', ui-monospace, monospace",
          size: 11,
        },
      },
    },
  },
  plugins: {
    legend: { display: false },
  },
};

export interface CollegeActivityChartProps {
  data: CollegeCount[];
}

/**
 * Renders the Borrowing Activity by College bar chart or an empty-state message.
 */
export function CollegeActivityChart({ data }: CollegeActivityChartProps): JSX.Element {
  const items = Array.isArray(data) ? data : [];

  if (items.length === 0) {
    return (
      <p className="chart-empty">
        No borrowing transactions recorded across colleges yet.
      </p>
    );
  }

  const chartData: ChartData<'bar'> = {
    labels: items.map((c) => c.college),
    datasets: [
      {
        label: 'Borrow requests',
        data: items.map((c) => c.count),
        backgroundColor: items.map((c) => getCollegeColor(c.college)),
        borderColor: items.map((c) => getCollegeBorderColor(c.college)),
        borderWidth: 1,
        borderRadius: 4,
        maxBarThickness: 40,
      },
    ],
  };

  return <Bar data={chartData} options={BAR_OPTIONS} />;
}
