'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@techmithra/billing-core';
import { Plus } from 'lucide-react';

interface PurchaseRow {
  id: string;
  purchase_number: string;
  supplier_invoice_number: string | null;
  purchase_date: string;
  total_amount: number;
  status: string;
  suppliers?: { name: string } | null;
}

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; purchase_price: number; gst_rate: number }>>([]);
  const [showAdd, setShowAdd] = useState(false);

  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [productId, setProductId] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('0');
  const [gstRate, setGstRate] = useState('18');

  const load = useCallback(async () => {
    const [purRes, supRes, prodRes] = await Promise.all([
      fetch('/api/v1/purchases'),
      fetch('/api/v1/suppliers'),
      fetch('/api/v1/products'),
    ]);
    if (purRes.ok) setPurchases((await purRes.json()).purchases ?? []);
    if (supRes.ok) setSuppliers((await supRes.json()).suppliers ?? []);
    if (prodRes.ok) setProducts((await prodRes.json()).products ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function onSelectProduct(id: string) {
    setProductId(id);
    const p = products.find((x) => x.id === id);
    if (p) {
      setDescription(p.name);
      setUnitCost(String(p.purchase_price));
      setGstRate(String(p.gst_rate));
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/v1/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplierId: supplierId || null,
        supplierInvoiceNumber: supplierInvoiceNumber || null,
        purchaseDate,
        items: [
          {
            productId: productId || null,
            description,
            quantity: Number(quantity),
            unitCost: Number(unitCost),
            gstRate: Number(gstRate),
          },
        ],
      }),
    });
    if (res.ok) {
      setShowAdd(false);
      setDescription('');
      setSupplierInvoiceNumber('');
      await load();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Purchases</h1>
          <p className="text-sm text-slate-600">
            Record supplier bills, GST input tax credit, and automatic stock-in movements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold px-4 py-2.5 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Record Purchase
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-5 py-3">Purchase #</th>
              <th className="text-left px-4 py-3">Supplier</th>
              <th className="text-left px-4 py-3">Bill #</th>
              <th className="text-left px-4 py-3">Date</th>
              <th className="text-right px-5 py-3">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {purchases.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                  No purchase bills recorded yet.
                </td>
              </tr>
            ) : (
              purchases.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-3 font-semibold text-[#0F4C81]">{p.purchase_number}</td>
                  <td className="px-4 py-3">{p.suppliers?.name ?? 'Direct Purchase'}</td>
                  <td className="px-4 py-3 text-slate-500">{p.supplier_invoice_number || '-'}</td>
                  <td className="px-4 py-3 text-slate-500 tabular-nums">{p.purchase_date}</td>
                  <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatINR(p.total_amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl p-6 max-w-md w-full space-y-3.5">
            <h2 className="text-lg font-bold text-slate-900">Record Purchase Bill</h2>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Select Supplier --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Supplier Bill #"
                value={supplierInvoiceNumber}
                onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <select
              value={productId}
              onChange={(e) => onSelectProduct(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Link Product (updates stock) --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Item Description *"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Qty"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Cost ₹"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="GST %"
                value={gstRate}
                onChange={(e) => setGstRate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-300">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#0F4C81] text-white font-semibold">
                Save Purchase
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
