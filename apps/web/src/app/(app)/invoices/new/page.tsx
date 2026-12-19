'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { amountInWordsINR, formatINR, INDIAN_STATES } from '@techmithra/billing-core';
import { calculateGstInvoice } from '@techmithra/gst-engine';
import type {
  DiscountType,
  InvoiceType,
  RoundingMode,
  TaxMode,
} from '@techmithra/shared-types';
import { createInvoiceSchema } from '@techmithra/validation';
import { Plus, Trash2 } from 'lucide-react';

interface ProductOption {
  id: string;
  name: string;
  hsn_sac: string | null;
  gst_rate: number;
  cess_rate: number;
  selling_price: number;
  tax_inclusive: boolean;
}

interface CustomerOption {
  id: string;
  name: string;
  state_code: string;
  gstin: string | null;
}

interface LineRow {
  productId: string;
  description: string;
  hsnSac: string;
  quantity: string;
  unitPrice: string;
  discountType: DiscountType;
  discountValue: string;
  gstRate: string;
  cessRate: string;
}

export default function NewInvoicePage() {
  const router = useRouter();
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [supplierStateCode, setSupplierStateCode] = useState('29');

  const [customerId, setCustomerId] = useState('');
  const [invoiceType, setInvoiceType] = useState<InvoiceType>('tax_invoice');
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [placeOfSupplyStateCode, setPlaceOfSupplyStateCode] = useState('29');
  const [taxMode, setTaxMode] = useState<TaxMode>('exclusive');
  const [invoiceDiscountType, setInvoiceDiscountType] = useState<DiscountType>('flat');
  const [invoiceDiscountValue, setInvoiceDiscountValue] = useState('0');
  const [roundingMode, setRoundingMode] = useState<RoundingMode>('nearest_rupee');
  const [notes, setNotes] = useState('');

  const [lines, setLines] = useState<LineRow[]>([
    {
      productId: '',
      description: '',
      hsnSac: '',
      quantity: '1',
      unitPrice: '0',
      discountType: 'flat',
      discountValue: '0',
      gstRate: '18',
      cessRate: '0',
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadMeta() {
      const [bizRes, prodRes, custRes] = await Promise.all([
        fetch('/api/v1/businesses/current'),
        fetch('/api/v1/products'),
        fetch('/api/v1/customers'),
      ]);
      if (bizRes.ok) {
        const b = await bizRes.json();
        if (b.organization?.state_code) {
          setSupplierStateCode(b.organization.state_code);
          setPlaceOfSupplyStateCode(b.organization.state_code);
        }
      }
      if (prodRes.ok) {
        const p = await prodRes.json();
        setProducts(p.products ?? []);
      }
      if (custRes.ok) {
        const c = await custRes.json();
        setCustomers(c.customers ?? []);
      }
    }
    loadMeta();
  }, []);

  function handleCustomerChange(id: string) {
    setCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found?.state_code) {
      setPlaceOfSupplyStateCode(found.state_code);
    }
  }

  function handleProductSelect(idx: number, prodId: string) {
    const prod = products.find((p) => p.id === prodId);
    setLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (!prod) return { ...row, productId: '' };
        return {
          ...row,
          productId: prod.id,
          description: prod.name,
          hsnSac: prod.hsn_sac ?? '',
          unitPrice: String(prod.selling_price),
          gstRate: String(prod.gst_rate),
          cessRate: String(prod.cess_rate ?? 0),
        };
      }),
    );
  }

  function updateLine(idx: number, patch: Partial<LineRow>) {
    setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      {
        productId: '',
        description: '',
        hsnSac: '',
        quantity: '1',
        unitPrice: '0',
        discountType: 'flat',
        discountValue: '0',
        gstRate: '18',
        cessRate: '0',
      },
    ]);
  }

  function removeLine(idx: number) {
    if (lines.length === 1) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  const preview = useMemo(() => {
    try {
      const validLines = lines.map((l) => ({
        productId: l.productId || null,
        description: l.description || 'Item',
        hsnSac: l.hsnSac || null,
        quantity: Number(l.quantity) > 0 ? l.quantity : '1',
        unitPrice: Number(l.unitPrice) >= 0 ? l.unitPrice : '0',
        discountType: l.discountType,
        discountValue: l.discountValue || '0',
        gstRate: l.gstRate || '0',
        cessRate: l.cessRate || '0',
      }));
      return calculateGstInvoice({
        invoiceType,
        supplierStateCode,
        placeOfSupplyStateCode,
        defaultTaxMode: taxMode,
        invoiceDiscountType,
        invoiceDiscountValue: invoiceDiscountValue || '0',
        roundingMode,
        items: validLines,
      });
    } catch {
      return null;
    }
  }, [
    lines,
    invoiceType,
    supplierStateCode,
    placeOfSupplyStateCode,
    taxMode,
    invoiceDiscountType,
    invoiceDiscountValue,
    roundingMode,
  ]);

  async function saveInvoice(finalizeImmediately: boolean) {
    setError(null);

    const payload = {
      customerId: customerId || null,
      invoiceType,
      invoiceDate,
      dueDate: dueDate || null,
      placeOfSupplyStateCode,
      taxMode,
      invoiceDiscountType,
      invoiceDiscountValue: Number(invoiceDiscountValue || 0),
      roundingMode,
      notes: notes || null,
      items: lines.map((line) => ({
        productId: line.productId || null,
        description: line.description,
        hsnSac: line.hsnSac || null,
        quantity: Number(line.quantity),
        unitPrice: Number(line.unitPrice),
        discountType: line.discountType,
        discountValue: Number(line.discountValue || 0),
        gstRate: Number(line.gstRate || 0),
        cessRate: Number(line.cessRate || 0),
      })),
    };
    const validation = createInvoiceSchema.safeParse(payload);
    if (!validation.success) {
      const messages = validation.error.issues.map((issue) => {
        const [section, index, field] = issue.path;
        if (section === 'items' && typeof index === 'number') {
          return `Item ${index + 1}${field ? ` ${String(field)}` : ''}: ${issue.message}`;
        }
        return `${issue.path.map(String).join('.') || 'Invoice'}: ${issue.message}`;
      });
      setError(messages.join(' • '));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...validation.data, finalizeImmediately }),
      });
      const json = await res.json();
      if (!res.ok) {
        const details = json.details as
          | { formErrors?: string[]; fieldErrors?: Record<string, string[]> }
          | undefined;
        const detailMessages = [
          ...(details?.formErrors ?? []),
          ...Object.entries(details?.fieldErrors ?? {}).flatMap(([field, errors]) =>
            errors.map((message) => `${field}: ${message}`),
          ),
        ];
        setError(detailMessages.length ? detailMessages.join(' • ') : json.error ?? 'Failed to save invoice');
        return;
      }
      router.push(`/invoices/${json.invoice.id}`);
      router.refresh();
    } catch {
      setError('Network error saving invoice');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Create GST Invoice</h1>
          <p className="text-sm text-slate-600">
            Live decimal GST preview — authoritative totals and numbering are computed server-side.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => saveInvoice(false)}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => saveInvoice(true)}
            className="px-4 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold cursor-pointer"
          >
            {submitting ? 'Saving...' : 'Save & Finalize'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Invoice Header Settings */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Type</label>
          <select
            value={invoiceType}
            onChange={(e) => setInvoiceType(e.target.value as InvoiceType)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="tax_invoice">Tax Invoice (GST)</option>
            <option value="bill_of_supply">Bill of Supply</option>
            <option value="non_gst">Non-GST Invoice</option>
            <option value="proforma">Proforma Invoice</option>
            <option value="credit_note">Credit Note</option>
            <option value="debit_note">Debit Note</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Customer</label>
          <select
            value={customerId}
            onChange={(e) => handleCustomerChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">Walk-in / Cash Customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.gstin ? `(${c.gstin})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Place of Supply
          </label>
          <select
            value={placeOfSupplyStateCode}
            onChange={(e) => setPlaceOfSupplyStateCode(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {INDIAN_STATES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Tax Mode</label>
          <select
            value={taxMode}
            onChange={(e) => setTaxMode(e.target.value as TaxMode)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="exclusive">Tax Exclusive (+ GST)</option>
            <option value="inclusive">Tax Inclusive (MRP includes GST)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Date</label>
          <input
            type="date"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Rounding</label>
          <select
            value={roundingMode}
            onChange={(e) => setRoundingMode(e.target.value as RoundingMode)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="nearest_rupee">Nearest Rupee</option>
            <option value="none">Exact (No Round-off)</option>
            <option value="round_up">Round Up</option>
            <option value="round_down">Round Down</option>
          </select>
        </div>

        <div className="flex items-end">
          <div className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
            Supply Type:{' '}
            {preview?.isInterState ? (
              <span className="text-indigo-700">Inter-State (IGST)</span>
            ) : (
              <span className="text-emerald-700">Intra-State (CGST + SGST)</span>
            )}
          </div>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Line Items</h2>
          <button
            type="button"
            onClick={addLine}
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Item
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] table-fixed text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-2.5 w-[280px]">Product / Description</th>
                <th className="text-left px-2 py-2.5 w-[100px]">HSN/SAC</th>
                <th className="text-right px-2 py-2.5 w-[80px]">Qty</th>
                <th className="text-right px-2 py-2.5 w-[120px]">Rate (₹)</th>
                <th className="text-right px-2 py-2.5 w-[140px]">Disc</th>
                <th className="text-right px-2 py-2.5 w-[90px]">GST %</th>
                <th className="text-right px-2 py-2.5 w-[90px]">Cess %</th>
                <th className="text-right px-4 py-2.5 w-[140px]">Line Total</th>
                <th className="w-[40px]"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((line, idx) => {
                const calcLine = preview?.lines[idx];
                return (
                  <tr key={idx} className="align-top">
                    <td className="px-4 py-2.5 space-y-1.5">
                      <select
                        value={line.productId}
                        onChange={(e) => handleProductSelect(idx, e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="">-- Custom / Pick Saved Product --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (₹{p.selling_price} • {p.gst_rate}%)
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        value={line.description}
                        onChange={(e) => updateLine(idx, { description: e.target.value })}
                        placeholder="Item or service description"
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <input
                        type="text"
                        value={line.hsnSac}
                        onChange={(e) => updateLine(idx, { hsnSac: e.target.value })}
                        placeholder="HSN"
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={line.quantity}
                        onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm text-right tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.unitPrice}
                        onChange={(e) => updateLine(idx, { unitPrice: e.target.value })}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm text-right tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.discountValue}
                          onChange={(e) => updateLine(idx, { discountValue: e.target.value })}
                          className="w-16 rounded border border-slate-300 px-1.5 py-1.5 text-sm text-right tabular-nums"
                        />
                        <select
                          value={line.discountType}
                          onChange={(e) =>
                            updateLine(idx, { discountType: e.target.value as DiscountType })
                          }
                          className="rounded border border-slate-300 px-1 py-1.5 text-xs bg-white"
                        >
                          <option value="flat">₹</option>
                          <option value="percentage">%</option>
                        </select>
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <select
                        value={line.gstRate}
                        onChange={(e) => updateLine(idx, { gstRate: e.target.value })}
                        className="w-full rounded border border-slate-300 px-1.5 py-1.5 text-sm bg-white tabular-nums"
                      >
                        {['0', '5', '12', '18', '28'].map((r) => (
                          <option key={r} value={r}>
                            {r}%
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2.5">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.cessRate}
                        onChange={(e) => updateLine(idx, { cessRate: e.target.value })}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm text-right tabular-nums"
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums pt-4">
                      {calcLine ? formatINR(calcLine.lineTotal) : '₹0.00'}
                    </td>
                    <td className="px-2 py-3.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove line"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Summary & Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Invoice-Level Discount
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                step="0.01"
                min="0"
                value={invoiceDiscountValue}
                onChange={(e) => setInvoiceDiscountValue(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
              <select
                value={invoiceDiscountType}
                onChange={(e) => setInvoiceDiscountType(e.target.value as DiscountType)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="flat">Flat (₹)</option>
                <option value="percentage">Percentage (%)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Notes / Customer Remarks
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Thank you for your business!"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Taxable Amount</span>
            <span className="font-medium tabular-nums">
              {preview ? formatINR(preview.taxableAmount) : '₹0.00'}
            </span>
          </div>
          {preview && !preview.isInterState && (
            <>
              <div className="flex justify-between text-slate-600">
                <span>CGST</span>
                <span className="tabular-nums">{formatINR(preview.cgstAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>SGST</span>
                <span className="tabular-nums">{formatINR(preview.sgstAmount)}</span>
              </div>
            </>
          )}
          {preview && preview.isInterState && (
            <div className="flex justify-between text-slate-600">
              <span>IGST</span>
              <span className="tabular-nums">{formatINR(preview.igstAmount)}</span>
            </div>
          )}
          {preview && Number(preview.cessAmount) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Cess</span>
              <span className="tabular-nums">{formatINR(preview.cessAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Round Off</span>
            <span className="tabular-nums">{preview ? formatINR(preview.roundOff) : '₹0.00'}</span>
          </div>
          <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline">
            <span className="font-bold text-slate-900 text-base">Grand Total</span>
            <span className="font-extrabold text-2xl text-[#0F4C81] tabular-nums">
              {preview ? formatINR(preview.grandTotal) : '₹0.00'}
            </span>
          </div>
          {preview && (
            <div className="text-xs text-slate-500 pt-1">
              In words: {amountInWordsINR(preview.grandTotal)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
