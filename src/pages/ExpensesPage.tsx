import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  ENTRY_STATUS_META,
  EXPENSE_TYPE_META,
  formatDate,
  formatRwf,
} from '../lib/format';
import type {
  Expense,
  ExpenseType,
  Phase,
  RentalUnit,
  SiblingSummary,
} from '../types';

interface ExpensesPageProps {
  siblings: SiblingSummary[];
  phases: Phase[];
  units: RentalUnit[];
  actingSiblingId: number | null;
  refreshKey: number;
  onRefresh: () => void;
  onEditExpense: (e: Expense) => void;
  onViewReceipt: (path: string, title: string) => void;
}

export const ExpensesPage: React.FC<ExpensesPageProps> = ({
  siblings,
  phases,
  units,
  actingSiblingId,
  refreshKey,
  onRefresh,
  onEditExpense,
  onViewReceipt,
}) => {
  const [rows, setRows] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [paidByFilter, setPaidByFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getExpenses()
      .then((res) => {
        if (active) setRows(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (phaseFilter !== 'all' && String(r.phase_id || '') !== phaseFilter) return false;
      if (typeFilter !== 'all' && r.expense_type !== typeFilter) return false;
      if (unitFilter === 'shared' && r.rental_unit_id !== null) return false;
      if (unitFilter !== 'all' && unitFilter !== 'shared' && String(r.rental_unit_id || '') !== unitFilter) {
        return false;
      }
      if (paidByFilter !== 'all' && String(r.paid_by_sibling_id || '') !== paidByFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.title} ${r.supplier_name || ''} ${r.notes || ''} ${r.phase_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, phaseFilter, typeFilter, unitFilter, paidByFilter, statusFilter, search]);

  const stats = useMemo(() => {
    let total = 0;
    let materials = 0;
    let labor = 0;
    let pending = 0;
    for (const r of filtered) {
      total += Number(r.total_amount || 0);
      if (r.expense_type === 'material') materials += Number(r.total_amount || 0);
      if (r.expense_type === 'labor') labor += Number(r.total_amount || 0);
      if (r.status !== 'verified') pending += Number(r.total_amount || 0);
    }
    return { total, materials, labor, pending };
  }, [filtered]);

  const handleToggleVerify = async (exp: Expense) => {
    const nextStatus = exp.status === 'verified' ? 'pending' : 'verified';
    await api.verifyExpense(exp.id, {
      status: nextStatus,
      verifiedBySiblingId: actingSiblingId,
    });
    onRefresh();
  };

  const handleDelete = async (exp: Expense) => {
    if (!window.confirm(`Delete expense "${exp.title}" (${formatRwf(exp.total_amount)})?`)) {
      return;
    }
    await api.deleteExpense(exp.id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-4 shadow-2xs">
          <div className="text-xs font-semibold text-[#78716C]">Filtered Total</div>
          <div className="mt-1.5 text-xl font-extrabold text-[#1C1917] tabular-nums">
            {formatRwf(stats.total)}
          </div>
          <div className="mt-1 text-xs text-[#78716C] tabular-nums">{filtered.length} purchases</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-4 shadow-2xs">
          <div className="text-xs font-semibold text-[#78716C]">Materials</div>
          <div className="mt-1.5 text-xl font-extrabold text-[#1C1917] tabular-nums">
            {formatRwf(stats.materials)}
          </div>
          <div className="mt-1 text-xs text-[#78716C]">Cement, bricks, steel, pipes</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-4 shadow-2xs">
          <div className="text-xs font-semibold text-[#78716C]">Labor / Fundis</div>
          <div className="mt-1.5 text-xl font-extrabold text-[#1C1917] tabular-nums">
            {formatRwf(stats.labor)}
          </div>
          <div className="mt-1 text-xs text-[#78716C]">Masons, plumbers, electricians</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-4 shadow-2xs">
          <div className="text-xs font-semibold text-[#78716C]">Pending Verification</div>
          <div className="mt-1.5 text-xl font-extrabold text-amber-700 tabular-nums">
            {formatRwf(stats.pending)}
          </div>
          <div className="mt-1 text-xs text-[#78716C]">Awaiting peer/treasurer check</div>
        </div>
      </div>

      {/* Filters & Purchases Table */}
      <div className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E7E5E0] space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, supplier, or fundi..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E7E5E0] text-sm focus:outline-none focus:ring-2 focus:ring-[#C2410C]/20"
              />
            </div>

            <select
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value)}
              className="rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white max-w-[200px]"
            >
              <option value="all">All Phases</option>
              {phases.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white"
            >
              <option value="all">All Categories</option>
              {(Object.keys(EXPENSE_TYPE_META) as ExpenseType[]).map((k) => (
                <option key={k} value={k}>
                  {EXPENSE_TYPE_META[k].label}
                </option>
              ))}
            </select>

            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white"
            >
              <option value="all">All Units</option>
              <option value="shared">Shared / Whole House</option>
              {units.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.name}
                </option>
              ))}
            </select>

            <select
              value={paidByFilter}
              onChange={(e) => setPaidByFilter(e.target.value)}
              className="rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white"
            >
              <option value="all">Paid By: Anyone</option>
              {siblings.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
            </select>

            <button
              type="button"
              onClick={() => api.downloadCsv('expenses')}
              className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E7E5E0] text-xs font-semibold text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">Loading expenses...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#1C1917]">No expenses match your filter</p>
            <p className="text-xs text-[#78716C] mt-1">
              Click &ldquo;+ Expense&rdquo; above to log materials, labor, or permits.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#E7E5E0] text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Item &amp; Supplier</th>
                  <th className="py-3 px-4">Phase &amp; Unit</th>
                  <th className="py-3 px-4">Qty × Price</th>
                  <th className="py-3 px-4">Paid By</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F1EC] text-sm">
                {filtered.map((exp) => {
                  const typeInfo = EXPENSE_TYPE_META[exp.expense_type] || EXPENSE_TYPE_META.other;
                  const statusInfo = ENTRY_STATUS_META[exp.status];
                  return (
                    <tr key={exp.id} className="hover:bg-[#FAF9F6]/70">
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#57534E] tabular-nums">
                        {formatDate(exp.expense_date)}
                      </td>
                      <td className="py-3.5 px-4 min-w-[210px]">
                        <div className="font-semibold text-[#1C1917] text-xs sm:text-sm">
                          {exp.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${typeInfo.className}`}>
                            {typeInfo.label}
                          </span>
                          {exp.supplier_name && (
                            <span className="text-[11px] text-[#78716C]">{exp.supplier_name}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 min-w-[170px]">
                        <div className="text-xs font-medium text-[#1C1917]">
                          {exp.phase_name || 'Unassigned Phase'}
                        </div>
                        <div className="text-[11px] text-[#78716C]">
                          {exp.unit_name || 'Shared / Whole House'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#57534E] tabular-nums">
                        {exp.quantity} {exp.unit_label} × {formatRwf(exp.unit_price)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[#1C1917]">
                          {exp.paid_by_color && (
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: exp.paid_by_color }}
                            />
                          )}
                          <span>{exp.paid_by_name || 'Shared Pool'}</span>
                        </div>
                        <div className="text-[11px] text-[#78716C]">
                          {exp.payment_source === 'out_of_pocket' ? 'Out-of-pocket' : 'Pool'} · {exp.payment_method}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-[#C2410C] tabular-nums">
                        {formatRwf(exp.total_amount)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          onClick={() => handleToggleVerify(exp)}
                          title={
                            exp.status === 'verified'
                              ? `Verified by ${exp.verified_by_name || 'sibling'} — click to mark pending`
                              : 'Click to verify this expense'
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${statusInfo.className}`}
                        >
                          {exp.status === 'verified' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {statusInfo.label}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          {exp.receipt_path && (
                            <button
                              onClick={() => onViewReceipt(exp.receipt_path!, exp.title)}
                              className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                              title="View receipt"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => onEditExpense(exp)}
                            className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(exp)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
