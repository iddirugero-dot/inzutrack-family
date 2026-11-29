import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  KeyRound,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatRwf } from '../lib/format';
import type { AuthUser, DashboardData, ProjectSettings, Sibling } from '../types';

interface ReportsSettingsPageProps {
  dashboard: DashboardData;
  currentUser: AuthUser;
  onRefresh: () => void;
  onPinUpdated: () => void;
}

export const ReportsSettingsPage: React.FC<ReportsSettingsPageProps> = ({
  dashboard,
  currentUser,
  onRefresh,
  onPinUpdated,
}) => {
  const [settingsForm, setSettingsForm] = useState<ProjectSettings>(dashboard.settings);
  const [siblingsForm, setSiblingsForm] = useState<Sibling[]>(dashboard.siblings);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // PIN change state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [pinErr, setPinErr] = useState<string | null>(null);
  const [pinSaving, setPinSaving] = useState(false);

  // Admin reset state
  const [resetTargetId, setResetTargetId] = useState<number>(
    dashboard.siblings.find((s) => s.id !== currentUser.id)?.id || currentUser.id
  );
  const [adminNewPin, setAdminNewPin] = useState('');
  const [adminPinMsg, setAdminPinMsg] = useState<string | null>(null);
  const [adminPinErr, setAdminPinErr] = useState<string | null>(null);

  useEffect(() => {
    setSettingsForm(dashboard.settings);
    setSiblingsForm(dashboard.siblings);
  }, [dashboard.settings, dashboard.siblings]);

  const handleSiblingChange = (idx: number, field: keyof Sibling, value: string | number) => {
    setSiblingsForm((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s))
    );
  };

  const handleSplitEqually = () => {
    const count = siblingsForm.length || 4;
    const total = Number(settingsForm.total_target_budget || 50000000);
    const each = Math.round(total / count);
    setSiblingsForm((prev) => prev.map((s) => ({ ...s, committed_amount: each })));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    setErrorMsg(null);
    try {
      await api.updateSettings({
        settings: settingsForm,
        siblings: siblingsForm,
      });
      setSaveMsg('Project & sibling settings saved.');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSaveMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!window.confirm('Restore this backup? Current database entries will be replaced.')) {
        return;
      }
      await api.importBackup(parsed);
      setSaveMsg('Backup restored successfully.');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleReset = async (mode: 'clear_transactions' | 'load_sample') => {
    const msg =
      mode === 'clear_transactions'
        ? 'Clear all contributions and expenses to start fresh? Your sibling names, phases, and rental units will remain.'
        : 'Reset everything back to the original 50M RWF sample family dataset?';
    if (!window.confirm(msg)) return;
    setErrorMsg(null);
    setSaveMsg(null);
    try {
      await api.resetData(mode);
      setSaveMsg(
        mode === 'clear_transactions'
          ? 'Cleared all transactions. Ready for your real family data.'
          : 'Sample dataset restored.'
      );
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset data.');
    }
  };

  const { summary, siblings, phases } = dashboard;
  const committedTotal = siblingsForm.reduce(
    (acc, s) => acc + Number(s.committed_amount || 0),
    0
  );

  const handleChangeOwnPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinErr(null);
    setPinMsg(null);
    if (newPin.trim().length < 4 || newPin.trim().length > 12) {
      setPinErr('PIN must be 4 to 12 characters.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinErr('New PIN and confirmation do not match.');
      return;
    }
    setPinSaving(true);
    try {
      await api.changePin({ currentPin, newPin: newPin.trim() });
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinMsg('Your private PIN has been updated.');
      onPinUpdated();
    } catch (err) {
      setPinErr(err instanceof Error ? err.message : 'Failed to update PIN.');
    } finally {
      setPinSaving(false);
    }
  };

  const handleAdminResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminPinErr(null);
    setAdminPinMsg(null);
    if (adminNewPin.trim().length < 4 || adminNewPin.trim().length > 12) {
      setAdminPinErr('New PIN must be 4 to 12 characters.');
      return;
    }
    try {
      await api.changePin({ targetSiblingId: resetTargetId, newPin: adminNewPin.trim() });
      const targetName = dashboard.siblings.find((s) => s.id === resetTargetId)?.name || 'Sibling';
      setAdminNewPin('');
      setAdminPinMsg(`Reset PIN for ${targetName} (they will need to sign in again).`);
      onRefresh();
    } catch (err) {
      setAdminPinErr(err instanceof Error ? err.message : 'Failed to reset PIN.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Family Financial Statement (Print / Save PDF) */}
      <section className="print-container bg-white rounded-2xl border border-[#E7E5E0] p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E7E5E0] pb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
              Family Financial Statement
            </div>
            <h2 className="text-xl font-extrabold text-[#1C1917] mt-0.5">
              {dashboard.settings.project_name}
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              {dashboard.settings.location} · Generated {formatDate(new Date().toISOString())}
            </p>
          </div>
          <button
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] cursor-pointer self-start"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0]">
            <div className="text-[#78716C]">Project Target</div>
            <div className="mt-1 text-base font-extrabold tabular-nums">
              {formatRwf(summary.totalTarget)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0]">
            <div className="text-[#78716C]">Total Contributed</div>
            <div className="mt-1 text-base font-extrabold text-[#0F5132] tabular-nums">
              {formatRwf(summary.totalContributed)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0]">
            <div className="text-[#78716C]">Total Spent</div>
            <div className="mt-1 text-base font-extrabold text-[#C2410C] tabular-nums">
              {formatRwf(summary.totalSpent)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0]">
            <div className="text-[#78716C]">Pool Cash Balance</div>
            <div className="mt-1 text-base font-extrabold tabular-nums">
              {formatRwf(summary.cashAvailable)}
            </div>
          </div>
        </div>

        {/* Sibling Share Table */}
        <div className="print-break-inside-avoid">
          <h3 className="text-sm font-bold text-[#1C1917] mb-2">Sibling Contribution Standing</h3>
          <div className="overflow-x-auto border border-[#E7E5E0] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#E7E5E0] text-[#78716C] uppercase">
                  <th className="py-2.5 px-3">Sibling</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3 text-right">Committed</th>
                  <th className="py-2.5 px-3 text-right">Contributed</th>
                  <th className="py-2.5 px-3 text-right">Verified</th>
                  <th className="py-2.5 px-3 text-right">Remaining</th>
                  <th className="py-2.5 px-3 text-right">Est. Rent/Mo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F1EC] tabular-nums">
                {siblings.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-3 font-semibold text-[#1C1917]">{s.name}</td>
                    <td className="py-2.5 px-3 text-[#57534E]">{s.role}</td>
                    <td className="py-2.5 px-3 text-right">{formatRwf(s.committed_amount)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#0F5132]">
                      {formatRwf(s.contributed)}
                    </td>
                    <td className="py-2.5 px-3 text-right">{formatRwf(s.verifiedContributed)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{formatRwf(s.remaining)}</td>
                    <td className="py-2.5 px-3 text-right text-[#0F5132]">
                      {formatRwf(s.projectedMonthlyShare)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Phase Budget Breakdown */}
        <div className="print-break-inside-avoid">
          <h3 className="text-sm font-bold text-[#1C1917] mb-2">Construction Phase Budget vs. Actual</h3>
          <div className="overflow-x-auto border border-[#E7E5E0] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#E7E5E0] text-[#78716C] uppercase">
                  <th className="py-2.5 px-3">Phase</th>
                  <th className="py-2.5 px-3 text-right">Allocated</th>
                  <th className="py-2.5 px-3 text-right">Spent</th>
                  <th className="py-2.5 px-3 text-right">Remaining</th>
                  <th className="py-2.5 px-3 text-right">Used %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F1EC] tabular-nums">
                {phases.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3 font-medium text-[#1C1917]">{p.name}</td>
                    <td className="py-2.5 px-3 text-right">{formatRwf(p.allocated_budget)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#C2410C]">
                      {formatRwf(p.spent)}
                    </td>
                    <td className="py-2.5 px-3 text-right">{formatRwf(p.remaining)}</td>
                    <td className="py-2.5 px-3 text-right">{p.utilizationPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Exports & Data Management */}
      <section className="no-print bg-white rounded-2xl border border-[#E7E5E0] p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#1C1917]">Exports, Backups &amp; Data Reset</h2>
          <p className="text-xs text-[#78716C]">
            Download spreadsheets for family meetings, save a full JSON backup, or clear sample data.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => api.downloadCsv('contributions')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-xs font-semibold text-[#1C1917] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#0F5132]" />
            Contributions CSV
          </button>
          <button
            type="button"
            onClick={() => api.downloadCsv('expenses')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-xs font-semibold text-[#1C1917] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#C2410C]" />
            Expenses CSV
          </button>
          <button
            type="button"
            onClick={() => api.downloadBackup()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-xs font-semibold text-[#1C1917] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#1D4ED8]" />
            Full JSON Backup
          </button>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-xs font-semibold text-[#1C1917] cursor-pointer">
            <Upload className="w-4 h-4 text-[#7C3AED]" />
            Restore JSON Backup
            <input type="file" accept=".json" className="hidden" onChange={handleImportBackup} />
          </label>
          <button
            type="button"
            onClick={() => handleReset('clear_transactions')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Start Fresh (Clear Transactions)
          </button>
          <button
            type="button"
            onClick={() => handleReset('load_sample')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E7E5E0] bg-white hover:bg-[#F3F1EC] text-xs font-semibold text-[#57534E] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Reload Sample Data
          </button>
        </div>
      </section>

      {/* Project & Siblings Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="no-print bg-white rounded-2xl border border-[#E7E5E0] p-6 shadow-2xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#1C1917]">Project &amp; Siblings Configuration</h2>
            <p className="text-xs text-[#78716C]">
              Customize your sibling names, roles, phone numbers, and target commitment shares.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        {saveMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4" />
            {saveMsg}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#57534E] mb-1">Project Title</label>
            <input
              type="text"
              value={settingsForm.project_name}
              onChange={(e) => setSettingsForm({ ...settingsForm, project_name: e.target.value })}
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1">Location</label>
            <input
              type="text"
              value={settingsForm.location || ''}
              onChange={(e) => setSettingsForm({ ...settingsForm, location: e.target.value })}
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1">
              Total Target Budget (RWF)
            </label>
            <input
              type="number"
              min="0"
              step="500000"
              value={settingsForm.total_target_budget}
              onChange={(e) =>
                setSettingsForm({
                  ...settingsForm,
                  total_target_budget: Number(e.target.value || 0),
                })
              }
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm font-semibold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1">Start Date</label>
            <input
              type="date"
              value={settingsForm.start_date || ''}
              onChange={(e) => setSettingsForm({ ...settingsForm, start_date: e.target.value })}
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1">
              Target Completion
            </label>
            <input
              type="date"
              value={settingsForm.target_completion_date || ''}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, target_completion_date: e.target.value })
              }
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-[#E7E5E0]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1C1917]">The 4 Siblings</h3>
              <p className="text-xs text-[#78716C] tabular-nums">
                Combined committed total: <strong>{formatRwf(committedTotal)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={handleSplitEqually}
              className="px-3 py-1.5 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-xs font-semibold text-[#1C1917] cursor-pointer"
            >
              Split {formatRwf(settingsForm.total_target_budget)} Equally
            </button>
          </div>

          <div className="space-y-2.5">
            {siblingsForm.map((s, idx) => (
              <div
                key={s.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] items-center"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-semibold text-[#78716C] mb-0.5">Name</label>
                  <input
                    type="text"
                    value={s.name}
                    onChange={(e) => handleSiblingChange(idx, 'name', e.target.value)}
                    className="w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-1.5 text-sm font-medium"
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-semibold text-[#78716C] mb-0.5">Role</label>
                  <input
                    type="text"
                    value={s.role}
                    onChange={(e) => handleSiblingChange(idx, 'role', e.target.value)}
                    className="w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-[#78716C] mb-0.5">Phone</label>
                  <input
                    type="text"
                    value={s.phone || ''}
                    onChange={(e) => handleSiblingChange(idx, 'phone', e.target.value)}
                    className="w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-semibold text-[#78716C] mb-0.5">
                    Committed Share (RWF)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100000"
                    value={s.committed_amount}
                    onChange={(e) =>
                      handleSiblingChange(idx, 'committed_amount', Number(e.target.value || 0))
                    }
                    className="w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums"
                  />
                </div>
                <div className="sm:col-span-1 flex flex-col items-start sm:items-center">
                  <label className="block text-[10px] font-semibold text-[#78716C] mb-0.5">Color</label>
                  <input
                    type="color"
                    value={s.color}
                    onChange={(e) => handleSiblingChange(idx, 'color', e.target.value)}
                    className="w-9 h-8 rounded-lg border border-[#E7E5E0] bg-white cursor-pointer"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>

      {/* Security & Sibling PINs */}
      <section className="no-print bg-white rounded-2xl border border-[#E7E5E0] p-6 shadow-2xs space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0F5132] flex items-center justify-center">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1C1917]">Security &amp; Sibling PINs</h2>
            <p className="text-xs text-[#78716C]">
              Keep your shared family link protected. Signed in as <strong>{currentUser.name}</strong>.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={handleChangeOwnPin}
            className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] space-y-3"
          >
            <div className="text-sm font-bold text-[#1C1917]">Change My PIN</div>
            {pinMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {pinMsg}
              </div>
            )}
            {pinErr && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {pinErr}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1">Current PIN</label>
              <input
                type="password"
                inputMode="numeric"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                required
                className="w-full rounded-lg border border-[#E7E5E0] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">New PIN (4+ chars)</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[#E7E5E0] bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">Confirm New PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[#E7E5E0] bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={pinSaving}
              className="px-4 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3D26] disabled:opacity-50 cursor-pointer"
            >
              {pinSaving ? 'Updating...' : 'Update My PIN'}
            </button>
          </form>

          {currentUser.is_admin === 1 && (
            <form
              onSubmit={handleAdminResetPin}
              className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] space-y-3"
            >
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#1C1917]">
                <ShieldCheck className="w-4 h-4 text-[#0F5132]" />
                <span>Admin: Reset a Sibling&apos;s PIN</span>
              </div>
              <p className="text-xs text-[#78716C]">
                If a sibling forgets their PIN, set a temporary one here and share it with them.
              </p>
              {adminPinMsg && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {adminPinMsg}
                </div>
              )}
              {adminPinErr && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {adminPinErr}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">Sibling</label>
                  <select
                    value={resetTargetId}
                    onChange={(e) => setResetTargetId(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-2 text-sm"
                  >
                    {dashboard.siblings.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">New Temporary PIN</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={adminNewPin}
                    onChange={(e) => setAdminNewPin(e.target.value)}
                    placeholder="4+ characters"
                    required
                    className="w-full rounded-lg border border-[#E7E5E0] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl border border-[#E7E5E0] bg-white hover:bg-[#F3F1EC] text-xs font-semibold text-[#1C1917] cursor-pointer"
              >
                Reset Sibling PIN
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
};
