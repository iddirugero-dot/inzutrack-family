import React, { useEffect, useState } from 'react';
import { Building, Edit3, Plus, Trash2, TrendingUp, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatRwf, UNIT_STATUS_META } from '../lib/format';
import type { RentalUnit, SiblingSummary, UnitStatus } from '../types';

interface RentalUnitsPageProps {
  totalTargetBudget: number;
  siblings: SiblingSummary[];
  refreshKey: number;
  onRefresh: () => void;
}

export const RentalUnitsPage: React.FC<RentalUnitsPageProps> = ({
  totalTargetBudget,
  siblings,
  refreshKey,
  onRefresh,
}) => {
  const [units, setUnits] = useState<RentalUnit[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<RentalUnit | null>(null);
  const [uName, setUName] = useState('');
  const [uType, setUType] = useState('1-Bedroom');
  const [uStatus, setUStatus] = useState<UnitStatus>('planning');
  const [uProgress, setUProgress] = useState('0');
  const [uRent, setURent] = useState('200000');
  const [uNotes, setUNotes] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getUnits()
      .then((res) => {
        if (active) setUnits(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const totalMonthlyRent = units.reduce((acc, u) => acc + Number(u.expected_monthly_rent || 0), 0);
  const totalAnnualRent = totalMonthlyRent * 12;
  const paybackYears =
    totalAnnualRent > 0 ? Math.round((totalTargetBudget / totalAnnualRent) * 10) / 10 : null;
  const grossYieldPct =
    totalTargetBudget > 0 ? Math.round((totalAnnualRent / totalTargetBudget) * 1000) / 10 : 0;

  const openAdd = () => {
    setEditingUnit(null);
    setUName('');
    setUType('1-Bedroom');
    setUStatus('planning');
    setUProgress('0');
    setURent('200000');
    setUNotes('');
    setModalOpen(true);
  };

  const openEdit = (u: RentalUnit) => {
    setEditingUnit(u);
    setUName(u.name);
    setUType(u.unit_type || '1-Bedroom');
    setUStatus(u.status);
    setUProgress(String(u.progress_pct));
    setURent(String(u.expected_monthly_rent));
    setUNotes(u.notes || '');
    setModalOpen(true);
  };

  const saveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: uName.trim(),
      unit_type: uType.trim(),
      status: uStatus,
      progress_pct: Math.max(0, Math.min(100, Math.round(Number(uProgress || 0)))),
      expected_monthly_rent: Math.max(0, Math.round(Number(uRent || 0))),
      notes: uNotes.trim(),
    };
    if (editingUnit) {
      await api.updateUnit(editingUnit.id, payload);
    } else {
      await api.createUnit(payload);
    }
    setModalOpen(false);
    onRefresh();
  };

  const handleQuickUpdate = async (u: RentalUnit, patch: Partial<RentalUnit>) => {
    await api.updateUnit(u.id, patch);
    onRefresh();
  };

  const handleDelete = async (u: RentalUnit) => {
    if (!window.confirm(`Delete "${u.name}"? Tagged expenses will become Shared / Whole House.`)) {
      return;
    }
    await api.deleteUnit(u.id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* ROI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="text-xs font-semibold text-[#78716C]">Planned Rental Units</div>
          <div className="mt-2 text-2xl font-extrabold text-[#1C1917] tabular-nums">
            {units.length} units
          </div>
          <div className="mt-1 text-xs text-[#78716C]">
            {units.filter((u) => u.status === 'ready' || u.status === 'rented').length} ready or leased
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="text-xs font-semibold text-[#78716C]">Projected Monthly Rent</div>
          <div className="mt-2 text-2xl font-extrabold text-[#0F5132] tabular-nums">
            {formatRwf(totalMonthlyRent)}
          </div>
          <div className="mt-1 text-xs text-[#78716C] tabular-nums">
            {formatRwf(totalAnnualRent)} / year
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="text-xs font-semibold text-[#78716C]">Gross Annual Yield</div>
          <div className="mt-2 text-2xl font-extrabold text-[#1C1917] tabular-nums">
            {grossYieldPct}%
          </div>
          <div className="mt-1 text-xs text-[#78716C] tabular-nums">
            Against {formatRwf(totalTargetBudget)} target
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C]">
            <span>Est. Payback Period</span>
            <TrendingUp className="w-4 h-4 text-[#0F5132]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1C1917] tabular-nums">
            {paybackYears ? `${paybackYears} yrs` : '—'}
          </div>
          <div className="mt-1 text-xs text-[#78716C]">At 100% occupancy (gross)</div>
        </div>
      </div>

      {/* Sibling Expected Monthly Split */}
      <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-bold text-[#1C1917]">
              Projected Monthly Rental Income per Sibling
            </h2>
            <p className="text-xs text-[#78716C]">
              Proportional to each sibling&apos;s committed equity share of the project
            </p>
          </div>
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Rental Unit
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {siblings.map((s) => (
            <div
              key={s.id}
              className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-[#1C1917]">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.name}
                </span>
                <span className="text-[11px] font-semibold text-[#78716C] tabular-nums">
                  {s.sharePct}%
                </span>
              </div>
              <div className="mt-2 text-base font-extrabold text-[#0F5132] tabular-nums">
                {formatRwf(s.projectedMonthlyShare)}
                <span className="text-xs font-normal text-[#78716C]"> / mo</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Rental Unit Cards */}
      {loading ? (
        <div className="p-8 text-center text-sm text-[#78716C]">Loading rental units...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {units.map((u) => {
            const statusMeta = UNIT_STATUS_META[u.status];
            return (
              <div
                key={u.id}
                className="bg-white rounded-2xl border border-[#E7E5E0] p-5 shadow-2xs flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#F3F1EC] text-[#0F5132] flex items-center justify-center shrink-0">
                        <Building className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-base text-[#1C1917] truncate">{u.name}</h3>
                        <span className="text-xs text-[#78716C]">{u.unit_type}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        value={u.status}
                        onChange={(e) =>
                          handleQuickUpdate(u, { status: e.target.value as UnitStatus })
                        }
                        className={`rounded-xl px-2.5 py-1 text-xs font-semibold cursor-pointer ${statusMeta.className}`}
                      >
                        <option value="planning">Planning</option>
                        <option value="in_progress">Under Construction</option>
                        <option value="ready">Ready to Lease</option>
                        <option value="rented">Rented</option>
                      </select>
                      <button
                        onClick={() => openEdit(u)}
                        className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                        title="Edit unit"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(u)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Delete unit"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {u.notes && (
                    <p className="mt-3 text-xs text-[#57534E] leading-relaxed">{u.notes}</p>
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-[#F3F1EC]">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-[#57534E]">Completion Progress</span>
                      <span className="font-bold text-[#1C1917] tabular-nums">{u.progress_pct}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={u.progress_pct}
                      onChange={(e) =>
                        handleQuickUpdate(u, { progress_pct: Number(e.target.value) })
                      }
                      className="w-full accent-[#0F5132] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <div>
                      <span className="text-[#78716C]">Expected Rent: </span>
                      <strong className="text-[#0F5132]">{formatRwf(u.expected_monthly_rent)}/mo</strong>
                    </div>
                    <div>
                      <span className="text-[#78716C]">Direct Spend: </span>
                      <strong className="text-[#1C1917]">{formatRwf(u.directSpent || 0)}</strong>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Unit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
              <h3 className="font-bold text-base text-[#1C1917]">
                {editingUnit ? 'Edit Rental Unit' : 'Add Rental Unit'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveUnit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">Unit Name</label>
                <input
                  type="text"
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  placeholder="e.g. Unit E — Loft Studio"
                  required
                  className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">Layout Type</label>
                  <input
                    type="text"
                    value={uType}
                    onChange={(e) => setUType(e.target.value)}
                    placeholder="1-Bedroom, 2-Bedroom, Studio"
                    className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">Status</label>
                  <select
                    value={uStatus}
                    onChange={(e) => setUStatus(e.target.value as UnitStatus)}
                    className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm bg-white"
                  >
                    <option value="planning">Planning</option>
                    <option value="in_progress">Under Construction</option>
                    <option value="ready">Ready to Lease</option>
                    <option value="rented">Rented</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Est. Monthly Rent (RWF)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={uRent}
                    onChange={(e) => setURent(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Progress (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={uProgress}
                    onChange={(e) => setUProgress(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm font-semibold tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={uNotes}
                  onChange={(e) => setUNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E7E5E0] text-sm font-medium text-[#57534E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3D26] cursor-pointer"
                >
                  Save Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
