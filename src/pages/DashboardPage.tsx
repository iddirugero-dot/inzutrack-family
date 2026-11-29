import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Eye,
  Hammer,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { formatDate, formatMonthLabel, formatRwf, formatRwfCompact } from '../lib/format';
import type { DashboardData } from '../types';
import type { NavTab } from '../components/Layout';

interface DashboardPageProps {
  data: DashboardData;
  actingSiblingId: number | null;
  onRefresh: () => void;
  onNavigate: (tab: NavTab) => void;
  onViewReceipt: (path: string, title: string) => void;
  onQuickAddForSibling: (siblingId: number) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  data,
  actingSiblingId,
  onRefresh,
  onNavigate,
  onViewReceipt,
  onQuickAddForSibling,
}) => {
  const { settings, summary, siblings, phases, monthlySeries, pendingQueue, recentActivity } = data;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const contribPct =
    summary.totalTarget > 0 ? Math.min(100, Math.round((summary.totalContributed / summary.totalTarget) * 1000) / 10) : 0;
  const spentPct =
    summary.totalTarget > 0 ? Math.min(100, Math.round((summary.totalSpent / summary.totalTarget) * 1000) / 10) : 0;
  const taskPct =
    summary.tasksTotal > 0 ? Math.round((summary.tasksCompleted / summary.tasksTotal) * 100) : 0;

  const phaseChartData = phases.map((p) => ({
    name: p.name.length > 18 ? `${p.name.slice(0, 16)}…` : p.name,
    fullName: p.name,
    Budget: p.allocated_budget,
    Spent: p.spent,
  }));

  const monthlyChartData = monthlySeries.map((m) => ({
    month: formatMonthLabel(m.month),
    Contributed: m.contributed,
    Spent: m.spent,
  }));

  const handleVerifyContribution = async (id: number) => {
    setBusyId(`c-${id}`);
    try {
      await api.verifyContribution(id, {
        status: 'verified',
        verifiedBySiblingId: actingSiblingId,
      });
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyExpense = async (id: number) => {
    setBusyId(`e-${id}`);
    try {
      await api.verifyExpense(id, {
        status: 'verified',
        verifiedBySiblingId: actingSiblingId,
      });
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleClearSample = async () => {
    if (!window.confirm('Clear all sample contributions and expenses so you can enter your real family transactions? Your 4 siblings, phases, and rental units will be kept.')) {
      return;
    }
    setResetBusy(true);
    setResetError(null);
    try {
      await api.resetData('clear_transactions');
      onRefresh();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Failed to clear sample data.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {resetError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {resetError}
        </div>
      )}
      {settings?.is_sample_data === 1 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-[#0F5132] text-white shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-emerald-950">
                Sample 50M RWF Family Renovation Loaded
              </h2>
              <p className="text-xs text-emerald-900/80 mt-0.5 leading-relaxed">
                Explore the dashboard with pre-filled Rwandan construction numbers. When ready, rename the 4 siblings or clear the sample transactions to log your real contributions and receipts.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('reports-settings')}
              className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/60 cursor-pointer"
            >
              Rename Siblings
            </button>
            <button
              onClick={handleClearSample}
              disabled={resetBusy}
              className="px-3.5 py-2 rounded-xl bg-[#0F5132] text-xs font-semibold text-white hover:bg-[#0B3D26] disabled:opacity-50 cursor-pointer"
            >
              {resetBusy ? 'Clearing...' : 'Start Fresh'}
            </button>
          </div>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C]">
            <span>Total Contributed</span>
            <Coins className="w-4 h-4 text-[#0F5132]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1C1917] tabular-nums">
            {formatRwf(summary.totalContributed)}
          </div>
          <div className="mt-2 w-full h-2 rounded-full bg-[#F3F1EC] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0F5132] transition-all"
              style={{ width: `${contribPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[#78716C] tabular-nums">
            <span>{contribPct}% of {formatRwfCompact(summary.totalTarget)}</span>
            <span>{formatRwfCompact(summary.remainingToContribute)} left</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C]">
            <span>Total Spent on Build</span>
            <Hammer className="w-4 h-4 text-[#C2410C]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1C1917] tabular-nums">
            {formatRwf(summary.totalSpent)}
          </div>
          <div className="mt-2 w-full h-2 rounded-full bg-[#F3F1EC] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#C2410C] transition-all"
              style={{ width: `${spentPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[#78716C] tabular-nums">
            <span>{spentPct}% of budget used</span>
            <span>{formatRwfCompact(summary.budgetRemaining)} left</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C]">
            <span>Cash Available in Pool</span>
            <Wallet className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <div
            className={`mt-2 text-2xl font-extrabold tabular-nums ${
              summary.cashAvailable < 0 ? 'text-red-700' : 'text-[#1C1917]'
            }`}
          >
            {formatRwf(summary.cashAvailable)}
          </div>
          <div className="mt-3 text-xs text-[#78716C] space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span>Verified inflows:</span>
              <span className="font-semibold text-[#1C1917]">{formatRwfCompact(summary.verifiedContributed)}</span>
            </div>
            <div className="flex justify-between">
              <span>Est. rental yield:</span>
              <span className="font-semibold text-[#0F5132]">{formatRwfCompact(summary.projectedMonthlyRent)}/mo</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C]">
            <span>Build Milestones &amp; Checks</span>
            <ClipboardCheck className="w-4 h-4 text-[#7C3AED]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1C1917] tabular-nums">
            {summary.tasksCompleted} / {summary.tasksTotal}{' '}
            <span className="text-sm font-semibold text-[#78716C]">({taskPct}%)</span>
          </div>
          <div className="mt-2 w-full h-2 rounded-full bg-[#F3F1EC] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#7C3AED] transition-all"
              style={{ width: `${taskPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-[#78716C]">Pending verification:</span>
            <span
              className={`font-semibold tabular-nums ${
                summary.pendingVerificationCount > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {summary.pendingVerificationCount} items
            </span>
          </div>
        </div>
      </div>

      {/* 4 Sibling Share Progress Cards */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-[#1C1917]">Sibling Contributions (50M RWF Pool)</h2>
            <p className="text-xs text-[#78716C]">
              Live progress toward each sibling&apos;s committed share
            </p>
          </div>
          <button
            onClick={() => onNavigate('contributions')}
            className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
          >
            View full ledger →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {siblings.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-[#E7E5E0] p-4 shadow-2xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="font-bold text-sm text-[#1C1917] truncate">{s.name}</span>
                  </div>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F3F1EC] text-[#57534E] shrink-0">
                    {s.role}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-lg font-extrabold text-[#1C1917] tabular-nums">
                    {formatRwf(s.contributed)}
                  </span>
                  <span className="text-xs font-bold tabular-nums" style={{ color: s.color }}>
                    {s.pct}%
                  </span>
                </div>

                <div className="mt-2 w-full h-2 rounded-full bg-[#F3F1EC] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${s.pct}%`, backgroundColor: s.color }}
                  />
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#F3F1EC] flex items-center justify-between text-xs text-[#78716C]">
                <span className="tabular-nums">
                  Left: <strong className="text-[#1C1917]">{formatRwfCompact(s.remaining)}</strong>
                </span>
                <button
                  onClick={() => onQuickAddForSibling(s.id)}
                  className="font-semibold text-[#0F5132] hover:underline cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-[#1C1917]">Phase Budget vs. Actual Spend</h3>
            <p className="text-xs text-[#78716C]">Allocated RWF compared to logged expenses per construction phase</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={phaseChartData} margin={{ top: 8, right: 8, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE7E1" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  interval={0}
                  angle={-22}
                  textAnchor="end"
                  height={56}
                />
                <YAxis
                  tickFormatter={(v) => formatRwfCompact(Number(v))}
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  width={52}
                />
                <Tooltip
                  formatter={(value: number) => formatRwf(value)}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E7E5E0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Budget" fill="#D6D3CD" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Spent" fill="#C2410C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-[#1C1917]">Monthly Cash Flow</h3>
            <p className="text-xs text-[#78716C]">Sibling contributions vs. construction spending by month</p>
          </div>
          <div className="h-72">
            {monthlyChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#78716C]">
                No monthly transactions logged yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE7E1" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#78716C' }} />
                  <YAxis
                    tickFormatter={(v) => formatRwfCompact(Number(v))}
                    tick={{ fontSize: 11, fill: '#78716C' }}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value: number) => formatRwf(value)}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E7E5E0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Contributed" fill="#0F5132" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Spent" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Bottom 2-column Queue & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1C1917]">Pending Verification Queue</h3>
              <p className="text-xs text-[#78716C]">
                Confirm sibling deposits and site receipts for full transparency
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
              {summary.pendingVerificationCount} pending
            </span>
          </div>

          {summary.pendingVerificationCount === 0 ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#1C1917]">All entries verified</p>
              <p className="text-xs text-[#78716C]">Every contribution and receipt has been confirmed.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {pendingQueue.contributions.map((c) => (
                <div
                  key={`c-${c.id}`}
                  className="p-3 rounded-xl border border-amber-200/80 bg-amber-50/40 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Contribution
                      </span>
                      <span className="text-xs font-bold text-[#1C1917] truncate">
                        {c.sibling_name}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#57534E] tabular-nums">
                      <strong>{formatRwf(c.amount)}</strong> · {c.payment_method} · {formatDate(c.contribution_date)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {c.receipt_path && (
                      <button
                        onClick={() => onViewReceipt(c.receipt_path!, `${c.sibling_name} Receipt`)}
                        className="p-1.5 rounded-lg border border-[#E7E5E0] bg-white text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                        title="View receipt"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleVerifyContribution(c.id)}
                      disabled={busyId === `c-${c.id}`}
                      className="px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] disabled:opacity-50 cursor-pointer"
                    >
                      {busyId === `c-${c.id}` ? '...' : 'Verify'}
                    </button>
                  </div>
                </div>
              ))}

              {pendingQueue.expenses.map((e) => (
                <div
                  key={`e-${e.id}`}
                  className="p-3 rounded-xl border border-amber-200/80 bg-amber-50/40 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                        Expense
                      </span>
                      <span className="text-xs font-bold text-[#1C1917] truncate">
                        {e.title}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#57534E] tabular-nums">
                      <strong>{formatRwf(e.total_amount)}</strong> · {e.phase_name || 'Unassigned'} · {formatDate(e.expense_date)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {e.receipt_path && (
                      <button
                        onClick={() => onViewReceipt(e.receipt_path!, e.title)}
                        className="p-1.5 rounded-lg border border-[#E7E5E0] bg-white text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                        title="View receipt"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleVerifyExpense(e.id)}
                      disabled={busyId === `e-${e.id}`}
                      className="px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] disabled:opacity-50 cursor-pointer"
                    >
                      {busyId === `e-${e.id}` ? '...' : 'Verify'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1C1917]">Recent Project Activity</h3>
              <p className="text-xs text-[#78716C]">Latest contributions and construction purchases</p>
            </div>
            <AlertCircle className="w-4 h-4 text-[#78716C]" />
          </div>

          {recentActivity.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#78716C]">
              No activity recorded yet. Use + Contribution or + Expense to get started.
            </div>
          ) : (
            <div className="divide-y divide-[#F3F1EC] max-h-80 overflow-y-auto pr-1">
              {recentActivity.map((item) => {
                const isContrib = item.kind === 'contribution';
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isContrib
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-orange-50 text-orange-700'
                        }`}
                      >
                        {isContrib ? (
                          <ArrowDownRight className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#1C1917] truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[#78716C] truncate">
                          {item.subtitle || (isContrib ? 'Contribution' : 'Expense')} ·{' '}
                          {formatDate(item.activity_date)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-bold tabular-nums ${
                          isContrib ? 'text-[#0F5132]' : 'text-[#C2410C]'
                        }`}
                      >
                        {isContrib ? '+' : '-'}
                        {formatRwf(item.amount)}
                      </div>
                      <div className="text-[10px] font-medium text-[#78716C] capitalize">
                        {item.status}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
