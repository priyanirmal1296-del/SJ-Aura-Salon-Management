import { useState, type FormEvent } from 'react';
import { X, Printer, Pencil, CheckCircle2, Sparkles } from 'lucide-react';
import type { SalonSettings, VisitRecord } from '../types';
import { apiFetch } from '../lib/api';
import { formatIndianDate, formatINR, formatTime12h } from '../lib/format';

interface VisitDetailModalProps {
  visit: VisitRecord | null;
  settings: SalonSettings | null;
  onClose: () => void;
  onEdit: (visit: VisitRecord) => void;
  onUpdated: (visit: VisitRecord) => void;
}

export function VisitDetailModal({
  visit,
  settings,
  onClose,
  onEdit,
  onUpdated,
}: VisitDetailModalProps) {
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState<'Cash' | 'UPI' | 'Card'>('Cash');
  const [collecting, setCollecting] = useState(false);
  const [err, setErr] = useState('');

  if (!visit) return null;

  const handleCollect = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    const amt = Number(collectAmount || visit.remaining_balance);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErr('Enter a valid amount greater than ₹0.');
      return;
    }

    setCollecting(true);
    try {
      const res = await apiFetch<{ visit: VisitRecord }>(
        `/api/visits/${visit.id}/collect-payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: amt,
            paymentMethod: collectMethod,
            note: 'Balance collected from receipt view',
          }),
        }
      );
      setCollectAmount('');
      onUpdated(res.visit);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to collect payment.');
    } finally {
      setCollecting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className="animate-fade-up bg-white rounded-3xl border border-[#DFC78B] shadow-2xl max-w-2xl w-full overflow-hidden my-auto print-surface">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#FDF5F7] via-white to-[#F8F1DE] px-6 py-5 border-b border-[#EDE0BD] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white border border-[#DFC78B] flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-[#B0883D]" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-[#2C2225]">
                {settings?.salon_name || 'SJ Aura'} — Entry #{visit.entry_number}
              </h3>
              <p className="text-xs text-[#6E5D62]">
                {formatIndianDate(visit.visit_date)} at {formatTime12h(visit.visit_time)}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="no-print p-2 rounded-xl text-[#6E5D62] hover:bg-[#F8E8EE] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Customer Info */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-[#FDFBF7] rounded-2xl p-4 border border-[#EDE0BD]/70">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#8C767D] font-semibold">
                Customer
              </p>
              <p className="text-sm font-bold text-[#2C2225] mt-0.5">{visit.customer_name}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#8C767D] font-semibold">
                Mobile
              </p>
              <p className="text-sm font-medium text-[#2C2225] mt-0.5 tabular-nums">
                {visit.customer_mobile || '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#8C767D] font-semibold">
                Payment Status
              </p>
              <span
                className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  visit.payment_status === 'Paid'
                    ? 'bg-emerald-50 text-emerald-700'
                    : visit.payment_status === 'Partially Paid'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-rose-50 text-rose-700'
                }`}
              >
                {visit.payment_status} ({visit.payment_method})
              </span>
            </div>
          </div>

          {/* Services Table */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6E5D62] mb-2">
              Services Availed
            </h4>
            <div className="rounded-2xl border border-[#EDE0BD]/80 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-[#FAF5EE] text-[#5E4D52] text-xs">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Service</th>
                    <th className="text-center px-3 py-2.5 font-semibold">Qty</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE0BD]/50">
                  {visit.services.map((s, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-2.5 font-medium text-[#2C2225]">{s.service_name}</td>
                      <td className="px-3 py-2.5 text-center text-[#5E4D52] tabular-nums">
                        {s.quantity}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[#2C2225] tabular-nums">
                        {formatINR(s.price * s.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals */}
          <div className="rounded-2xl bg-[#FDFBF7] border border-[#EDE0BD]/80 p-4 space-y-2 text-sm">
            <div className="flex justify-between text-[#5E4D52]">
              <span>Subtotal</span>
              <span className="font-medium tabular-nums">{formatINR(visit.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#5E4D52]">
              <span>Discount</span>
              <span className="font-medium text-rose-700 tabular-nums">
                -{formatINR(visit.discount)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#EDE0BD] text-base font-bold text-[#2C2225]">
              <span>Final Bill Amount</span>
              <span className="tabular-nums">{formatINR(visit.final_amount)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Amount Received</span>
              <span className="tabular-nums">{formatINR(visit.amount_received)}</span>
            </div>
            <div className="flex justify-between font-bold text-rose-700">
              <span>Pending Balance</span>
              <span className="tabular-nums">{formatINR(visit.remaining_balance)}</span>
            </div>
          </div>

          {visit.notes && (
            <div className="text-xs text-[#5E4D52] bg-[#FDF5F7] border border-[#F2D4DE] rounded-xl px-4 py-3">
              <span className="font-semibold text-[#9C4362]">Notes:</span> {visit.notes}
            </div>
          )}

          {/* Collect Pending Balance Section */}
          {visit.remaining_balance > 0 && (
            <form
              onSubmit={handleCollect}
              className="no-print rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
                  Collect Pending Balance ({formatINR(visit.remaining_balance)})
                </p>
              </div>
              {err && <p className="text-xs text-rose-700 font-medium">{err}</p>}
              <div className="flex flex-wrap gap-2.5">
                <input
                  type="number"
                  min="1"
                  max={visit.remaining_balance}
                  step="1"
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  placeholder={`Full ₹${visit.remaining_balance}`}
                  className="flex-1 min-w-[130px] px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm tabular-nums"
                />
                <select
                  value={collectMethod}
                  onChange={(e) => setCollectMethod(e.target.value as 'Cash' | 'UPI' | 'Card')}
                  className="px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm font-medium"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                </select>
                <button
                  type="submit"
                  disabled={collecting}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{collecting ? 'Saving...' : 'Record Payment'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer Actions */}
        <div className="no-print px-6 py-4 bg-[#FAF5EE] border-t border-[#EDE0BD] flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#DFC78B] text-xs font-semibold text-[#2C2225] hover:bg-[#F8F1DE] cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#B0883D]" />
            <span>Print Receipt</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(visit);
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B95D7C] hover:bg-[#9C4362] text-white text-xs font-semibold cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit Entry</span>
          </button>
        </div>
      </div>
    </div>
  );
}
