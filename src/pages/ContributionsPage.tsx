import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  ENTRY_STATUS_META,
  formatDate,
  formatRwf,
  PAYMENT_METHODS,
} from '../lib/format';
import type { Contribution, SiblingSummary } from '../types';

interface ContributionsPageProps {
  siblings: SiblingSummary[];
  actingSiblingId: number | null;
  refreshKey: number;
  onRefresh: () => void;
  onAddContribution: (siblingId?: number) => void;
  onEditContribution: (c: Contribution) => void;
  onViewReceipt: (path: string, title: string) => void;
}

export const ContributionsPage: React.FC<ContributionsPageProps> = ({
  siblings,
  actingSiblingId,
  refreshKey,
  onRefresh,
  onAddContribution,
  onEditContribution,
  onViewReceipt,
}) => {
  const [rows, setRows] = useState<Contribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [siblingFilter, setSiblingFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getContributions()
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
      if (siblingFilter !== 'all' && String(r.sibling_id) !== siblingFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (methodFilter !== 'all' && r.payment_method !== methodFilter) return false;
      if (q) {
        const hay = `${r.sibling_name || ''} ${r.reference_code || ''} ${r.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, siblingFilter, statusFilter, methodFilter, search]);

  const filteredTotal = useMemo(
    () => filtered.reduce((acc, r) => acc + Number(r.amount || 0), 0),
    [filtered]
  );

  const handleToggleVerify = async (c: Contribution) => {
    const nextStatus = c.status === 'verified' ? 'pending' : 'verified';
    await api.verifyContribution(c.id, {
      status: nextStatus,
      verifiedBySiblingId: actingSiblingId,
    });
    onRefresh();
  };

  const handleDelete = async (c: Contribution) => {
    if (!window.confirm(`Delete ${formatRwf(c.amount)} contribution from ${c.sibling_name}?`)) {
      return;
    }
    await api.deleteContribution(c.id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* 4 Detailed Sibling Share Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {siblings.map((s) => (
          <div
            key={s.id}
            className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <h3 className="font-bold text-sm text-[#1C1917] truncate">{s.name}</h3>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F3F1EC] text-[#57534E]">
                  {s.sharePct}% share
                </span>
              </div>

              <div className="mt-3 text-xl font-extrabold text-[#1C1917] tabular-nums">
                {formatRwf(s.contributed)}
              </div>
              <div className="text-xs text-[#78716C] tabular-nums">
                of {formatRwf(s.committed_amount)} target ({s.pct}%)
              </div>

              <div className="mt-2.5 w-full h-2 rounded-full bg-[#F3F1EC] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${s.pct}%`, backgroundColor: s.color }}
                />
              </div>

              <div className="mt-3 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between text-[#57534E]">
                  <span>Verified:</span>
                  <span className="font-semibold text-emerald-700">{formatRwf(s.verifiedContributed)}</span>
                </div>
                <div className="flex justify-between text-[#57534E]">
                  <span>Pending:</span>
                  <span className="font-semibold text-amber-700">{formatRwf(s.pendingContributed)}</span>
                </div>
                <div className="flex justify-between text-[#57534E]">
                  <span>Remaining:</span>
                  <span className="font-bold text-[#1C1917]">{formatRwf(s.remaining)}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => onAddContribution(s.id)}
              className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-xs font-semibold text-[#1C1917] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#0F5132]" />
              Log for {s.name}
            </button>
          </div>
        ))}
      </div>

      {/* Filters & Ledger */}
      <div className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E7E5E0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reference or notes..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E7E5E0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5132]/20"
              />
            </div>

            <select
              value={siblingFilter}
              onChange={(e) => setSiblingFilter(e.target.value)}
              className="rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white"
            >
              <option value="all">All Siblings</option>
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

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white"
            >
              <option value="all">All Methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-3">
            <div className="text-xs text-[#78716C] tabular-nums">
              Showing <strong>{filtered.length}</strong> entries ·{' '}
              <strong className="text-[#0F5132]">{formatRwf(filteredTotal)}</strong>
            </div>
            <button
              type="button"
              onClick={() => api.downloadCsv('contributions')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E7E5E0] text-xs font-semibold text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">Loading contributions...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#1C1917]">No contributions match your filter</p>
            <p className="text-xs text-[#78716C] mt-1">
              Click &ldquo;+ Contribution&rdquo; above to log a sibling deposit.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#E7E5E0] text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Sibling</th>
                  <th className="py-3 px-4">Method &amp; Ref</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F1EC] text-sm">
                {filtered.map((c) => {
                  const statusInfo = ENTRY_STATUS_META[c.status];
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF9F6]/70">
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#57534E] tabular-nums">
                        {formatDate(c.contribution_date)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#1C1917]">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: c.sibling_color || '#0F5132' }}
                          />
                          {c.sibling_name}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-medium text-[#1C1917]">{c.payment_method}</div>
                        {c.reference_code && (
                          <div className="text-[11px] text-[#78716C] font-mono">{c.reference_code}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-xs text-[#57534E] line-clamp-2">{c.notes || '—'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-[#0F5132] tabular-nums">
                        {formatRwf(c.amount)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          onClick={() => handleToggleVerify(c)}
                          title={
                            c.status === 'verified'
                              ? `Verified by ${c.verified_by_name || 'sibling'} — click to mark pending`
                              : 'Click to verify this contribution'
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${statusInfo.className}`}
                        >
                          {c.status === 'verified' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {statusInfo.label}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          {c.receipt_path && (
                            <button
                              onClick={() =>
                                onViewReceipt(c.receipt_path!, `${c.sibling_name} — ${formatRwf(c.amount)}`)
                              }
                              className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                              title="View receipt"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => onEditContribution(c)}
                            className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(c)}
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
