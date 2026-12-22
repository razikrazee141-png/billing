'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { amountInWordsINR, formatINR, getStateName } from '@techmithra/billing-core';
import Image from 'next/image';
import {
  CheckCircle2,
  CreditCard,
  MessageCircle,
  Printer,
  XCircle,
} from 'lucide-react';

interface InvoiceDetail {
  id: string;
  invoice_number: string | null;
  invoice_type: string;
  status: string;
  invoice_date: string;
  due_date: string | null;
  place_of_supply_state_code: string;
  is_inter_state: boolean;
  taxable_amount: number;
  discount_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  round_off: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  notes: string | null;
  terms_and_conditions: string | null;
  customer_snapshot: Record<string, string | null>;
  business_snapshot: Record<string, string | null>;
}

interface InvoiceItemRow {
  id: string;
  description: string;
  hsn_sac: string | null;
  quantity: number;
  unit_price: number;
  taxable_value: number;
  gst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  line_total: number;
}

interface OrganizationBranding {
  logo_url: string | null;
}

type PrintLayout = 'modern' | 'professional' | 'thermal_80' | 'thermal_58';

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [items, setItems] = useState<InvoiceItemRow[]>([]);
  const [organization, setOrganization] = useState<OrganizationBranding | null>(null);
  const [layout, setLayout] = useState<PrintLayout>('modern');
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Payment & Cancel modals
  const [showPay, setShowPay] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('upi');
  const [payRef, setPayRef] = useState('');

  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/v1/invoices/${params.id}`);
    if (res.ok) {
      const json = await res.json();
      setInvoice(json.invoice);
      setItems(json.items ?? []);
      setOrganization(json.organization ?? null);
      setPayAmount(String(json.invoice?.balance_amount ?? 0));
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleFinalize() {
    setError(null);
    const res = await fetch(`/api/v1/invoices/${params.id}/finalize`, { method: 'POST' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Failed to finalize');
      return;
    }
    setActionMsg(`Invoice finalized as ${json.invoiceNumber}`);
    await load();
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    setError(null);
    const res = await fetch('/api/v1/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partyType: 'customer',
        customerId: invoice.customer_snapshot?.id ?? null,
        invoiceId: invoice.id,
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: payMethod,
        amount: Number(payAmount),
        reference: payRef || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Failed to record payment');
      return;
    }
    setShowPay(false);
    setActionMsg('Payment recorded and allocated.');
    await load();
  }

  async function handleCancelInvoice(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/v1/invoices/${params.id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: cancelReason }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Failed to cancel invoice');
      return;
    }
    setShowCancel(false);
    setActionMsg('Invoice cancelled and credit note issued.');
    await load();
  }

  if (loading) return <div className="p-8 text-sm text-slate-500">Loading invoice...</div>;
  if (!invoice) return <div className="p-8 text-sm text-rose-600">Invoice not found.</div>;

  const biz = invoice.business_snapshot ?? {};
  const cust = invoice.customer_snapshot ?? {};
  const isThermal = layout === 'thermal_80' || layout === 'thermal_58';

  const whatsappText = encodeURIComponent(
    `Hello ${cust.name || 'Customer'},\nHere is your ${invoice.invoice_type.replace('_', ' ')} ${invoice.invoice_number || 'Draft'} dated ${invoice.invoice_date} from ${biz.name || 'Techmithra'}.\nTotal Amount: ${formatINR(invoice.total_amount)}\nBalance Due: ${formatINR(invoice.balance_amount)}`,
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase text-slate-500 mr-1">Print Layout:</span>
          {(
            [
              ['modern', 'Modern A4'],
              ['professional', 'Professional A4'],
              ['thermal_80', '80mm Thermal'],
              ['thermal_58', '58mm Thermal'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLayout(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                layout === id
                  ? 'bg-[#0F4C81] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoice.status === 'draft' && (
            <button
              type="button"
              onClick={handleFinalize}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Finalize &amp; Assign Number
            </button>
          )}
          {['finalized', 'partially_paid', 'overdue'].includes(invoice.status) &&
            Number(invoice.balance_amount) > 0 && (
              <button
                type="button"
                onClick={() => setShowPay(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-xs font-semibold cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                Record Payment
              </button>
            )}
          {['finalized', 'partially_paid', 'paid', 'overdue'].includes(invoice.status) && (
            <button
              type="button"
              onClick={() => setShowCancel(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              Cancel / Credit Note
            </button>
          )}
          <a
            href={`https://wa.me/?text=${whatsappText}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-semibold"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="no-print p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="no-print p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {actionMsg}
        </div>
      )}

      {/* Printable Invoice Canvas */}
      <div
        className={`print-only-container bg-white border border-slate-200 rounded-xl shadow-xs mx-auto ${
          layout === 'thermal_58'
            ? 'max-w-[260px] p-3 text-[11px] font-mono'
            : layout === 'thermal_80'
              ? 'max-w-[340px] p-4 text-xs font-mono'
              : 'max-w-4xl p-8'
        }`}
      >
        <div
          className={`flex justify-between gap-4 pb-5 border-b ${
            layout === 'professional' ? 'border-slate-900 border-b-2' : 'border-slate-200'
          } ${isThermal ? 'flex-col text-center' : 'flex-row items-start'}`}
        >
          <div className={`flex gap-3 ${isThermal ? 'flex-col items-center text-center' : 'items-start'}`}>
            {organization?.logo_url && (
              <Image
                src={organization.logo_url}
                alt={`${biz.name || 'Company'} logo`}
                width={isThermal ? 48 : 72}
                height={isThermal ? 48 : 72}
                unoptimized
                className={`${isThermal ? 'h-12 w-12' : 'h-16 w-16'} shrink-0 rounded-md object-contain`}
              />
            )}
            <div>
            <h2 className="text-xl font-extrabold text-[#0A2540]">{biz.name || 'Business'}</h2>
            {biz.gstin && (
              <div className="text-xs font-semibold text-slate-800 font-mono-num mt-0.5">
                GSTIN: {biz.gstin}
              </div>
            )}
            <div className="text-xs text-slate-600 mt-0.5">
              {[biz.address_line1, biz.city, biz.pincode].filter(Boolean).join(', ')}
            </div>
            {biz.state_code && (
              <div className="text-xs text-slate-600">
                State: {getStateName(biz.state_code)} (Code: {biz.state_code})
              </div>
            )}
            {biz.phone && <div className="text-xs text-slate-600">Ph: {biz.phone}</div>}
            </div>
          </div>

          <div className={isThermal ? 'text-center' : 'text-right'}>
            <span className="inline-block px-2.5 py-0.5 rounded bg-[#EBF4FC] text-[#0F4C81] text-[11px] font-extrabold uppercase tracking-wider">
              {invoice.invoice_type.replace('_', ' ')}
            </span>
            <div className="text-lg font-extrabold text-[#0A2540] mt-1 font-mono-num">
              {invoice.invoice_number || 'DRAFT (Unnumbered)'}
            </div>
            <div className="text-xs text-slate-600">Invoice Date: {invoice.invoice_date}</div>
            {invoice.due_date && (
              <div className="text-xs text-slate-600">Due Date: {invoice.due_date}</div>
            )}
            <div className="text-xs text-slate-600 capitalize">
              Status: {invoice.status.replace('_', ' ')}
            </div>
          </div>
        </div>

        {/* Bill To & Place of Supply */}
        <div
          className={`py-4 border-b border-slate-200 ${
            isThermal ? 'space-y-2' : 'grid grid-cols-2 gap-6'
          }`}
        >
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Billed To
            </div>
            <div className="font-bold text-slate-900 mt-0.5">
              {cust.name || 'Walk-in Customer'}
            </div>
            {cust.gstin && (
              <div className="text-xs text-slate-700 font-mono-num">GSTIN: {cust.gstin}</div>
            )}
            {cust.billing_address && (
              <div className="text-xs text-slate-600">{cust.billing_address}</div>
            )}
          </div>
          <div className={isThermal ? '' : 'text-right'}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Place of Supply
            </div>
            <div className="text-xs font-semibold text-slate-800 mt-0.5">
              {invoice.place_of_supply_state_code} — {getStateName(invoice.place_of_supply_state_code)}
            </div>
            <div className="text-xs text-slate-500">
              {invoice.is_inter_state ? 'Inter-State Supply (IGST)' : 'Intra-State Supply (CGST + SGST)'}
            </div>
          </div>
        </div>

        {/* Items */}
        <div className="py-4 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-2">Description</th>
                {!isThermal && <th className="py-2">HSN/SAC</th>}
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Rate</th>
                {!isThermal && <th className="py-2 text-right">Taxable</th>}
                {!isThermal && <th className="py-2 text-right">GST%</th>}
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it) => (
                <tr key={it.id}>
                  <td className="py-2.5 pr-2 font-medium text-slate-900">{it.description}</td>
                  {!isThermal && (
                    <td className="py-2.5 text-slate-500 font-mono-num text-xs">
                      {it.hsn_sac || '-'}
                    </td>
                  )}
                  <td className="py-2.5 text-right tabular-nums">{it.quantity}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatINR(it.unit_price)}</td>
                  {!isThermal && (
                    <td className="py-2.5 text-right tabular-nums">{formatINR(it.taxable_value)}</td>
                  )}
                  {!isThermal && <td className="py-2.5 text-right tabular-nums">{it.gst_rate}%</td>}
                  <td className="py-2.5 text-right font-bold text-[#0A2540] tabular-nums">
                    {formatINR(it.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="border-t border-slate-200 pt-4 flex flex-col items-end space-y-1">
          <div className="w-full sm:w-72 flex justify-between text-xs text-slate-600">
            <span>Taxable Value</span>
            <span className="tabular-nums">{formatINR(invoice.taxable_amount)}</span>
          </div>
          {!invoice.is_inter_state ? (
            <>
              <div className="w-full sm:w-72 flex justify-between text-xs text-slate-600">
                <span>CGST</span>
                <span className="tabular-nums">{formatINR(invoice.cgst_amount)}</span>
              </div>
              <div className="w-full sm:w-72 flex justify-between text-xs text-slate-600">
                <span>SGST</span>
                <span className="tabular-nums">{formatINR(invoice.sgst_amount)}</span>
              </div>
            </>
          ) : (
            <div className="w-full sm:w-72 flex justify-between text-xs text-slate-600">
              <span>IGST</span>
              <span className="tabular-nums">{formatINR(invoice.igst_amount)}</span>
            </div>
          )}
          {Number(invoice.cess_amount) > 0 && (
            <div className="w-full sm:w-72 flex justify-between text-xs text-slate-600">
              <span>Cess</span>
              <span className="tabular-nums">{formatINR(invoice.cess_amount)}</span>
            </div>
          )}
          {Number(invoice.round_off) !== 0 && (
            <div className="w-full sm:w-72 flex justify-between text-xs text-slate-600">
              <span>Round Off</span>
              <span className="tabular-nums">{formatINR(invoice.round_off)}</span>
            </div>
          )}
          <div className="w-full sm:w-72 flex justify-between pt-2 border-t-2 border-slate-900 font-extrabold text-base text-[#0A2540]">
            <span>Grand Total</span>
            <span className="tabular-nums">{formatINR(invoice.total_amount)}</span>
          </div>
          <div className="w-full sm:w-72 flex justify-between text-xs text-slate-600">
            <span>Paid / Balance</span>
            <span className="tabular-nums">
              {formatINR(invoice.paid_amount)} / {formatINR(invoice.balance_amount)}
            </span>
          </div>
        </div>

        <div
          className={`mt-6 pt-4 border-t border-slate-200 text-xs text-slate-600 ${
            isThermal ? 'space-y-2' : 'grid grid-cols-3 gap-6 items-end'
          }`}
        >
          <div className={isThermal ? 'space-y-1' : 'col-span-2 space-y-1.5'}>
            <div>
              <strong>Amount in Words:</strong> {amountInWordsINR(invoice.total_amount)}
            </div>
            {biz.bank_name && (
              <div>
                <strong>Bank Details:</strong> {biz.bank_name} • A/C: {biz.bank_account_number} •
                IFSC: {biz.bank_ifsc} {biz.upi_id ? `• UPI: ${biz.upi_id}` : ''}
              </div>
            )}
            {invoice.terms_and_conditions && (
              <div className="text-slate-500 pt-1 whitespace-pre-line">
                {invoice.terms_and_conditions}
              </div>
            )}
          </div>
          {!isThermal && (
            <div className="text-right border-t border-dashed border-slate-300 pt-2">
              <div className="font-semibold text-slate-800">For {biz.name || 'Business'}</div>
              <div className="text-[11px] text-slate-500 mt-6">Authorized Signatory</div>
            </div>
          )}
        </div>
      </div>

      {/* Record Payment Modal */}
      {showPay && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={handleRecordPayment}
            className="bg-white rounded-xl p-6 max-w-md w-full space-y-4 shadow-xl"
          >
            <h3 className="font-bold text-lg text-slate-900">Record Payment</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
                <option value="card">Card</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Reference / UTR
              </label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPay(false)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm rounded-lg bg-[#0F4C81] text-white font-semibold"
              >
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel / Credit Note Modal */}
      {showCancel && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={handleCancelInvoice}
            className="bg-white rounded-xl p-6 max-w-md w-full space-y-4 shadow-xl"
          >
            <h3 className="font-bold text-lg text-rose-700">Cancel Invoice &amp; Issue Credit Note</h3>
            <p className="text-xs text-slate-600">
              Finalized invoices remain in your audit trail. Cancelling creates a linked Credit Note
              and reverses tracked inventory movements.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reason *</label>
              <input
                type="text"
                required
                minLength={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Customer returned items / Wrong GSTIN"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCancel(false)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-300"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm rounded-lg bg-rose-600 text-white font-semibold"
              >
                Confirm Cancellation
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
