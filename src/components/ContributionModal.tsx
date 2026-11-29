import React, { useEffect, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatRwf, PAYMENT_METHODS, todayIso } from '../lib/format';
import type { Contribution, SiblingSummary } from '../types';

interface ContributionModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  siblings: SiblingSummary[];
  actingSiblingId: number | null;
  initialSiblingId?: number | null;
  editingContribution?: Contribution | null;
}

export const ContributionModal: React.FC<ContributionModalProps> = ({
  open,
  onClose,
  onSaved,
  siblings,
  actingSiblingId,
  initialSiblingId,
  editingContribution,
}) => {
  const [siblingId, setSiblingId] = useState<number>(0);
  const [amount, setAmount] = useState<string>('');
  const [contributionDate, setContributionDate] = useState<string>(todayIso());
  const [paymentMethod, setPaymentMethod] = useState<string>('MTN MoMo');
  const [referenceCode, setReferenceCode] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [markVerified, setMarkVerified] = useState<boolean>(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [removeReceipt, setRemoveReceipt] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setReceiptFile(null);
    setRemoveReceipt(false);

    if (editingContribution) {
      setSiblingId(editingContribution.sibling_id);
      setAmount(String(editingContribution.amount));
      setContributionDate(editingContribution.contribution_date);
      setPaymentMethod(editingContribution.payment_method);
      setReferenceCode(editingContribution.reference_code || '');
      setNotes(editingContribution.notes || '');
      setMarkVerified(editingContribution.status === 'verified');
    } else {
      const defaultSib = initialSiblingId || actingSiblingId || siblings[0]?.id || 0;
      setSiblingId(defaultSib);
      setAmount('');
      setContributionDate(todayIso());
      setPaymentMethod('MTN MoMo');
      setReferenceCode('');
      setNotes('');
      setMarkVerified(false);
    }
  }, [open, editingContribution, initialSiblingId, actingSiblingId, siblings]);

  if (!open) return null;

  const selectedSibling = siblings.find((s) => s.id === siblingId);

  const addPreset = (delta: number) => {
    const current = Number(amount || 0);
    const next = Math.max(0, (Number.isFinite(current) ? current : 0) + delta);
    setAmount(String(next));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedAmount = Math.round(Number(amount));
    if (!siblingId || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid positive RWF amount.');
      return;
    }

    const fd = new FormData();
    fd.append('sibling_id', String(siblingId));
    fd.append('amount', String(parsedAmount));
    fd.append('contribution_date', contributionDate);
    fd.append('payment_method', paymentMethod);
    fd.append('reference_code', referenceCode.trim());
    fd.append('notes', notes.trim());
    if (actingSiblingId) {
      fd.append('logged_by_sibling_id', String(actingSiblingId));
    }
    if (!editingContribution && markVerified) {
      fd.append('status', 'verified');
      if (actingSiblingId) {
        fd.append('verified_by_sibling_id', String(actingSiblingId));
      }
    }
    if (receiptFile) {
      fd.append('receipt', receiptFile);
    }
    if (removeReceipt) {
      fd.append('remove_receipt', 'true');
    }

    setSaving(true);
    try {
      if (editingContribution) {
        await api.updateContribution(editingContribution.id, fd);
      } else {
        await api.createContribution(fd);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save contribution.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#1C1917]">
              {editingContribution ? 'Edit Sibling Contribution' : 'Log Sibling Contribution'}
            </h2>
            <p className="text-xs text-[#78716C]">
              Record funds contributed toward a sibling&apos;s share of the project pool.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
              Sibling
            </label>
            <select
              value={siblingId}
              onChange={(e) => setSiblingId(Number(e.target.value))}
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
              required
            >
              {siblings.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — Remaining: {formatRwf(s.remaining)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#57534E]">
                Amount (RWF)
              </label>
              {selectedSibling && (
                <span className="text-[11px] text-[#78716C] tabular-nums">
                  Share target: {formatRwf(selectedSibling.committed_amount)}
                </span>
              )}
            </div>
            <input
              type="number"
              min="1"
              step="100"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 2500000"
              className="w-full rounded-xl border border-[#E7E5E0] px-3.5 py-2.5 text-base font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
              required
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              <button
                type="button"
                onClick={() => addPreset(500000)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#F3F1EC] hover:bg-[#E7E5E0] text-[#1C1917] cursor-pointer"
              >
                +500K
              </button>
              <button
                type="button"
                onClick={() => addPreset(1000000)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#F3F1EC] hover:bg-[#E7E5E0] text-[#1C1917] cursor-pointer"
              >
                +1M
              </button>
              <button
                type="button"
                onClick={() => addPreset(2500000)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#F3F1EC] hover:bg-[#E7E5E0] text-[#1C1917] cursor-pointer"
              >
                +2.5M
              </button>
              {selectedSibling && selectedSibling.remaining > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(String(selectedSibling.remaining))}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                >
                  Remaining ({formatRwf(selectedSibling.remaining)})
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Contribution Date
              </label>
              <input
                type="date"
                value={contributionDate}
                onChange={(e) => setContributionDate(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
              Transaction / Reference Code (Optional)
            </label>
            <input
              type="text"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="e.g. MOMO-884129 or BK-TXN-2026"
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Second installment for roofing and plumbing"
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
              Transfer Screenshot / Bank Slip (JPG, PNG, WEBP, PDF)
            </label>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#D6D3CD] bg-[#FAF9F6] px-3.5 py-2.5 cursor-pointer hover:bg-[#F3F1EC] transition-colors">
              <span className="flex items-center gap-2 text-xs text-[#57534E] truncate">
                <Upload className="w-4 h-4 shrink-0 text-[#0F5132]" />
                <span className="truncate">
                  {receiptFile
                    ? receiptFile.name
                    : editingContribution?.receipt_path && !removeReceipt
                      ? 'Current receipt attached (click to replace)'
                      : 'Choose screenshot or PDF receipt...'}
                </span>
              </span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                className="hidden"
                onChange={(e) => {
                  setReceiptFile(e.target.files?.[0] || null);
                  setRemoveReceipt(false);
                }}
              />
            </label>
            {editingContribution?.receipt_path && !receiptFile && !removeReceipt && (
              <button
                type="button"
                onClick={() => setRemoveReceipt(true)}
                className="mt-1.5 text-xs text-red-600 hover:underline cursor-pointer"
              >
                Remove existing receipt
              </button>
            )}
          </div>

          {!editingContribution && (
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] cursor-pointer">
              <input
                type="checkbox"
                checked={markVerified}
                onChange={(e) => setMarkVerified(e.target.checked)}
                className="rounded border-stone-300 text-[#0F5132] focus:ring-[#0F5132]"
              />
              <span className="text-xs text-[#57534E]">
                Mark as <strong className="text-[#1C1917]">Verified</strong> immediately (leave unchecked for peer/treasurer review)
              </span>
            </label>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E7E5E0] text-sm font-medium text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3D26] disabled:opacity-50 cursor-pointer"
            >
              {saving
                ? 'Saving...'
                : editingContribution
                  ? 'Save Changes'
                  : 'Log Contribution'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
