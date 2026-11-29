import React, { useEffect, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  EXPENSE_TYPE_META,
  formatRwf,
  PAYMENT_METHODS,
  todayIso,
  UNIT_LABELS,
} from '../lib/format';
import type {
  Expense,
  ExpenseType,
  PaymentSource,
  Phase,
  RentalUnit,
  SiblingSummary,
} from '../types';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  siblings: SiblingSummary[];
  phases: Phase[];
  units: RentalUnit[];
  actingSiblingId: number | null;
  editingExpense?: Expense | null;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  open,
  onClose,
  onSaved,
  siblings,
  phases,
  units,
  actingSiblingId,
  editingExpense,
}) => {
  const [title, setTitle] = useState('');
  const [expenseType, setExpenseType] = useState<ExpenseType>('material');
  const [phaseId, setPhaseId] = useState<string>('');
  const [unitId, setUnitId] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('1');
  const [unitLabel, setUnitLabel] = useState<string>('bags');
  const [unitPrice, setUnitPrice] = useState<string>('');
  const [supplierName, setSupplierName] = useState<string>('');
  const [expenseDate, setExpenseDate] = useState<string>(todayIso());
  const [paymentSource, setPaymentSource] = useState<PaymentSource>('project_pool');
  const [paidBySiblingId, setPaidBySiblingId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('MTN MoMo');
  const [alsoRecordContribution, setAlsoRecordContribution] = useState<boolean>(true);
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

    if (editingExpense) {
      setTitle(editingExpense.title);
      setExpenseType(editingExpense.expense_type);
      setPhaseId(editingExpense.phase_id ? String(editingExpense.phase_id) : '');
      setUnitId(editingExpense.rental_unit_id ? String(editingExpense.rental_unit_id) : '');
      setQuantity(String(editingExpense.quantity));
      setUnitLabel(editingExpense.unit_label || 'pcs');
      setUnitPrice(String(editingExpense.unit_price));
      setSupplierName(editingExpense.supplier_name || '');
      setExpenseDate(editingExpense.expense_date);
      setPaymentSource(editingExpense.payment_source);
      setPaidBySiblingId(
        editingExpense.paid_by_sibling_id ? String(editingExpense.paid_by_sibling_id) : ''
      );
      setPaymentMethod(editingExpense.payment_method || 'MTN MoMo');
      setAlsoRecordContribution(false);
      setNotes(editingExpense.notes || '');
      setMarkVerified(editingExpense.status === 'verified');
    } else {
      const defaultPhase = phases.find((p) => p.status === 'in_progress') || phases[0];
      setTitle('');
      setExpenseType('material');
      setPhaseId(defaultPhase ? String(defaultPhase.id) : '');
      setUnitId('');
      setQuantity('1');
      setUnitLabel('bags');
      setUnitPrice('');
      setSupplierName('');
      setExpenseDate(todayIso());
      setPaymentSource('project_pool');
      setPaidBySiblingId(actingSiblingId ? String(actingSiblingId) : siblings[0] ? String(siblings[0].id) : '');
      setPaymentMethod('MTN MoMo');
      setAlsoRecordContribution(true);
      setNotes('');
      setMarkVerified(false);
    }
  }, [open, editingExpense, phases, siblings, actingSiblingId]);

  if (!open) return null;

  const qtyNum = Number(quantity || 0);
  const priceNum = Number(unitPrice || 0);
  const computedTotal =
    Number.isFinite(qtyNum) && Number.isFinite(priceNum) && qtyNum > 0 && priceNum > 0
      ? Math.round(qtyNum * priceNum)
      : 0;

  const paidBySibling = siblings.find((s) => String(s.id) === paidBySiblingId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Please describe what was bought or paid for.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0 || !Number.isFinite(priceNum) || priceNum <= 0) {
      setError('Quantity and unit price must be positive numbers.');
      return;
    }

    const fd = new FormData();
    fd.append('title', title.trim());
    fd.append('expense_type', expenseType);
    fd.append('phase_id', phaseId);
    fd.append('rental_unit_id', unitId);
    fd.append('quantity', String(qtyNum));
    fd.append('unit_label', unitLabel.trim() || 'pcs');
    fd.append('unit_price', String(Math.round(priceNum)));
    fd.append('total_amount', String(computedTotal));
    fd.append('supplier_name', supplierName.trim());
    fd.append('expense_date', expenseDate);
    fd.append('payment_source', paymentSource);
    fd.append('paid_by_sibling_id', paidBySiblingId);
    fd.append('payment_method', paymentMethod);
    fd.append('notes', notes.trim());

    if (actingSiblingId) {
      fd.append('logged_by_sibling_id', String(actingSiblingId));
    }
    if (!editingExpense && paymentSource === 'out_of_pocket' && alsoRecordContribution && paidBySiblingId) {
      fd.append('alsoRecordContribution', 'true');
    }
    if (!editingExpense && markVerified) {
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
      if (editingExpense) {
        await api.updateExpense(editingExpense.id, fd);
      } else {
        await api.createExpense(fd);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#1C1917]">
              {editingExpense ? 'Edit Construction Expense' : 'Log Construction Expense'}
            </h2>
            <p className="text-xs text-[#78716C]">
              Track materials, fundi labor, permits, or transport with quantity, unit price, and receipts.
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                What was bought / paid for?
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Cimerwa 42.5N Cement 50kg or Masonry Fundi Crew"
                className="w-full rounded-xl border border-[#E7E5E0] px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Category
              </label>
              <select
                value={expenseType}
                onChange={(e) => setExpenseType(e.target.value as ExpenseType)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
              >
                {(Object.keys(EXPENSE_TYPE_META) as ExpenseType[]).map((key) => (
                  <option key={key} value={key}>
                    {EXPENSE_TYPE_META[key].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Construction Phase
              </label>
              <select
                value={phaseId}
                onChange={(e) => setPhaseId(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
              >
                <option value="">Unassigned Phase</option>
                {phases.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Target Rental Unit
              </label>
              <select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
              >
                <option value="">Shared / Whole House</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                  Quantity
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                  Unit Label
                </label>
                <input
                  list="unit-label-options"
                  value={unitLabel}
                  onChange={(e) => setUnitLabel(e.target.value)}
                  placeholder="bags, trips, days..."
                  className="w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
                />
                <datalist id="unit-label-options">
                  {UNIT_LABELS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                  Unit Price (RWF)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder="e.g. 12800"
                  className="w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E7E5E0]">
              <span className="text-xs font-medium text-[#78716C]">
                Calculated Total ({qtyNum || 0} {unitLabel || 'pcs'} × {formatRwf(priceNum || 0)})
              </span>
              <span className="text-base font-bold text-[#1C1917] tabular-nums">
                {formatRwf(computedTotal)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Supplier / Hardware / Fundi Name
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="e.g. Nyamirambo Hardware / Fundi Bosco"
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Purchase / Payment Date
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Payment Source
              </label>
              <select
                value={paymentSource}
                onChange={(e) => setPaymentSource(e.target.value as PaymentSource)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
              >
                <option value="project_pool">Shared Project Pool</option>
                <option value="out_of_pocket">Sibling Out-of-Pocket</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                {paymentSource === 'out_of_pocket' ? 'Paid By (Sibling)' : 'Handled / Paid By'}
              </label>
              <select
                value={paidBySiblingId}
                onChange={(e) => setPaidBySiblingId(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
              >
                <option value="">Shared / Unspecified</option>
                {siblings.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!editingExpense && paymentSource === 'out_of_pocket' && paidBySiblingId && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoRecordContribution}
                onChange={(e) => setAlsoRecordContribution(e.target.checked)}
                className="mt-0.5 rounded border-emerald-400 text-[#0F5132] focus:ring-[#0F5132]"
              />
              <span className="text-xs text-emerald-950 leading-relaxed">
                <strong>Also count as a contribution</strong> toward{' '}
                <strong>{paidBySibling?.name || 'this sibling'}&apos;s</strong> 12.5M share (creates a linked{' '}
                <em>Direct Supplier Payment</em> contribution for {formatRwf(computedTotal)}).
              </span>
            </label>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
              Notes / Delivery Details (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Delivered to site, checked quantity with fundi"
              className="w-full rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
              Receipt / Invoice Photo or PDF
            </label>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#D6D3CD] bg-[#FAF9F6] px-3.5 py-2.5 cursor-pointer hover:bg-[#F3F1EC] transition-colors">
              <span className="flex items-center gap-2 text-xs text-[#57534E] truncate">
                <Upload className="w-4 h-4 shrink-0 text-[#C2410C]" />
                <span className="truncate">
                  {receiptFile
                    ? receiptFile.name
                    : editingExpense?.receipt_path && !removeReceipt
                      ? 'Current receipt attached (click to replace)'
                      : 'Attach hardware receipt, MoMo slip, or PDF invoice...'}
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
            {editingExpense?.receipt_path && !receiptFile && !removeReceipt && (
              <button
                type="button"
                onClick={() => setRemoveReceipt(true)}
                className="mt-1.5 text-xs text-red-600 hover:underline cursor-pointer"
              >
                Remove existing receipt
              </button>
            )}
          </div>

          {!editingExpense && (
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] cursor-pointer">
              <input
                type="checkbox"
                checked={markVerified}
                onChange={(e) => setMarkVerified(e.target.checked)}
                className="rounded border-stone-300 text-[#0F5132] focus:ring-[#0F5132]"
              />
              <span className="text-xs text-[#57534E]">
                Mark as <strong className="text-[#1C1917]">Verified</strong> immediately (leave unchecked for peer verification)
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
              className="px-5 py-2.5 rounded-xl bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] disabled:opacity-50 cursor-pointer"
            >
              {saving
                ? 'Saving...'
                : editingExpense
                  ? 'Save Changes'
                  : 'Log Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
