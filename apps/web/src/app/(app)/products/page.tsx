'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@techmithra/billing-core';
import { Plus, Search } from 'lucide-react';

interface ProductRow {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  hsn_sac: string | null;
  gst_rate: number;
  purchase_price: number;
  selling_price: number;
  min_stock: number;
  is_active: boolean;
  stock_balances?: Array<{ quantity: number }>;
}

export default function ProductsPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [hsnSac, setHsnSac] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [openingStock, setOpeningStock] = useState('0');
  const [minStock, setMinStock] = useState('5');

  const load = useCallback(async () => {
    const q = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
    const res = await fetch(`/api/v1/products${q}`);
    if (res.ok) {
      const json = await res.json();
      setProducts(json.products ?? []);
    }
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/v1/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        sku: sku || null,
        barcode: barcode || null,
        hsnSac: hsnSac || null,
        gstRate: Number(gstRate),
        purchasePrice: Number(purchasePrice),
        sellingPrice: Number(sellingPrice),
        openingStock: Number(openingStock),
        minStock: Number(minStock),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Failed to add product');
      return;
    }
    setShowAdd(false);
    setName('');
    setSku('');
    setBarcode('');
    setHsnSac('');
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products &amp; Services</h1>
          <p className="text-sm text-slate-600">
            Manage HSN/SAC codes, GST slabs, selling rates, and opening stock.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold px-4 py-2.5 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, SKU, barcode, or HSN..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-5 py-3">Product</th>
                <th className="text-left px-4 py-3">SKU / Barcode</th>
                <th className="text-left px-4 py-3">HSN/SAC</th>
                <th className="text-right px-4 py-3">GST %</th>
                <th className="text-right px-4 py-3">Purchase</th>
                <th className="text-right px-4 py-3">Selling</th>
                <th className="text-right px-5 py-3">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No products found. Add your first item to start billing quickly.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const totalQty = (p.stock_balances ?? []).reduce(
                    (acc, b) => acc + Number(b.quantity ?? 0),
                    0,
                  );
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">{p.name}</td>
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {p.sku || '-'} {p.barcode ? `• ${p.barcode}` : ''}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.hsn_sac || '-'}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{p.gst_rate}%</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatINR(p.purchase_price)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatINR(p.selling_price)}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            totalQty <= p.min_stock
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {totalQty}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-xl p-6 max-w-lg w-full space-y-4 shadow-xl"
          >
            <h2 className="text-lg font-bold text-slate-900">Add Product / Service</h2>
            {error && (
              <div className="p-2.5 rounded bg-red-50 text-xs text-red-700">{error}</div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">SKU</label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Barcode</label>
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">HSN / SAC</label>
                <input
                  type="text"
                  value={hsnSac}
                  onChange={(e) => setHsnSac(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">GST Rate</label>
                <select
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {['0', '5', '12', '18', '28'].map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Purchase Price (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Selling Price (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Opening Stock
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={openingStock}
                  onChange={(e) => setOpeningStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Minimum Stock Alert
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm rounded-lg bg-[#0F4C81] text-white font-semibold"
              >
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
