import type { EntryStatus, ExpenseType, PhaseStatus, UnitStatus } from '../types';

export function formatRwf(amount: number | null | undefined): string {
  const value = Math.round(Number(amount || 0));
  return `${value.toLocaleString('en-US')} RWF`;
}

export function formatRwfCompact(amount: number | null | undefined): string {
  const n = Number(amount || 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    return `${sign}${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    return `${sign}${k % 1 === 0 ? k.toFixed(0) : k.toFixed(0)}K`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const trimmed = iso.slice(0, 10);
  const parts = trimmed.split('-');
  if (parts.length !== 3) return iso;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  if (!y || !m) return ym;
  const date = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const ENTRY_STATUS_META: Record<EntryStatus, { label: string; className: string }> = {
  verified: {
    label: 'Verified',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  pending: {
    label: 'Pending',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
};

export const PHASE_STATUS_META: Record<PhaseStatus, { label: string; className: string }> = {
  not_started: {
    label: 'Not Started',
    className: 'bg-stone-100 text-stone-700 border border-stone-200',
  },
  in_progress: {
    label: 'In Progress',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  completed: {
    label: 'Completed',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
};

export const UNIT_STATUS_META: Record<UnitStatus, { label: string; className: string }> = {
  planning: {
    label: 'Planning',
    className: 'bg-stone-100 text-stone-700 border border-stone-200',
  },
  in_progress: {
    label: 'Under Construction',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  ready: {
    label: 'Ready to Lease',
    className: 'bg-sky-50 text-sky-800 border border-sky-200',
  },
  rented: {
    label: 'Rented',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
};

export const EXPENSE_TYPE_META: Record<ExpenseType, { label: string; className: string }> = {
  material: {
    label: 'Material',
    className: 'bg-stone-100 text-stone-800 border border-stone-200',
  },
  labor: {
    label: 'Labor / Fundi',
    className: 'bg-blue-50 text-blue-800 border border-blue-200',
  },
  equipment: {
    label: 'Equipment',
    className: 'bg-purple-50 text-purple-800 border border-purple-200',
  },
  permit: {
    label: 'Permits & Fees',
    className: 'bg-teal-50 text-teal-800 border border-teal-200',
  },
  transport: {
    label: 'Transport',
    className: 'bg-orange-50 text-orange-800 border border-orange-200',
  },
  other: {
    label: 'Other',
    className: 'bg-zinc-100 text-zinc-700 border border-zinc-200',
  },
};

export const PAYMENT_METHODS = [
  'MTN MoMo',
  'Airtel Money',
  'Bank Transfer',
  'Cash',
  'Direct Supplier Payment',
];

export const UNIT_LABELS = ['pcs', 'bags', 'trips', 'days', 'sheets', 'm²', 'meters', 'lump sum'];
