'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@techmithra/billing-core';
import { Plus } from 'lucide-react';

interface PaymentRow {
  id: string;
  party_type: string;
  payment_date: string;
  payment_method: string;
  amount: number;
  allocated_amount: number;
  reference: string | null;
  customers?: { name: string } | null;
  suppliers?: { name: string } | null;
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [invoices, setInvoices] = useState<Array<{ id: string; invoice_number: string | null; balance_amount: number; customer_id: string | null }>>([]);
  const [showAdd, setShowAdd] = useState(false);

  const [invoiceId, setInvoiceId] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');

  const load = useCallback(async () => {
    const [payRes, invRes] = await Promise.all([
      fetch('/api/v1/payments'),
      fetch('/api/v1/invoices?status=finalized'),
    ]);
    if (payRes.ok) setPayments((await payRes.json()).payments ?? []);
    if (invRes.ok) setInvoices((await invRes.json()).invoices ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const inv = invoices.find((i) => i.id === invoiceId);
    const res = await fetch('/api/v1/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partyType: 'customer',
        customerId: inv?.customer_id ?? null,
        invoiceId: invoiceId || null,
        paymentDate,
        paymentMethod,
        amount: Number(amount),
        reference: reference || null,
      }),
    });
    if (res.ok) {
      setShowAdd(false);
      setAmount('');
      setReference('');
      await load();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
          <p className="text-sm text-slate-600">
            Track Cash, UPI, Bank, Card, and Cheque receipts and allocate them to invoices.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold px-4 py-2.5 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Record Payment
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-5 py-3">Date</th>
              <th className="text-left px-4 py-3">Party</th>
              <th className="text-left px-4 py-3">Method</th>
              <th className="text-left px-4 py-3">Reference</th>
              <th className="text-right px-5 py-3">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                  No payments recorded yet.
                </td>
              </tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-3 tabular-nums text-slate-600">{p.payment_date}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {p.customers?.name ?? p.suppliers?.name ?? 'Direct Receipt'}
                  </td>
                  <td className="px-4 py-3 uppercase text-xs font-semibold text-slate-600">
                    {p.payment_method.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{p.reference || '-'}</td>
                  <td className="px-5 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                    {formatINR(p.amount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Record Customer Payment</h2>
            <select
              value={invoiceId}
              onChange={(e) => {
                setInvoiceId(e.target.value);
                const found = invoices.find((i) => i.id === e.target.value);
                if (found) setAmount(String(found.balance_amount));
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Optional: Allocate to Finalized Invoice --</option>
              {invoices.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.invoice_number} (Due: {formatINR(i.balance_amount)})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="Amount (₹) *"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="UTR / Reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-300">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#0F4C81] text-white font-semibold">
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
