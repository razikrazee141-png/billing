'use client';

import { useCallback, useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

interface BalanceRow {
  id: string;
  quantity: number;
  products?: { id: string; name: string; sku: string | null; min_stock: number } | null;
  warehouses?: { id: string; name: string } | null;
}

interface MovementRow {
  id: string;
  movement_type: string;
  quantity_delta: number;
  notes: string | null;
  created_at: string;
  products?: { name: string } | null;
  warehouses?: { name: string } | null;
}

export default function InventoryPage() {
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; name: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string }>>([]);
  const [showAdj, setShowAdj] = useState(false);

  const [productId, setProductId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    const [invRes, prodRes] = await Promise.all([
      fetch('/api/v1/inventory'),
      fetch('/api/v1/products'),
    ]);
    if (invRes.ok) {
      const json = await invRes.json();
      setBalances(json.balances ?? []);
      setMovements(json.movements ?? []);
      setWarehouses(json.warehouses ?? []);
      if (json.warehouses?.[0]?.id && !warehouseId) {
        setWarehouseId(json.warehouses[0].id);
      }
    }
    if (prodRes.ok) {
      const pJson = await prodRes.json();
      setProducts(pJson.products ?? []);
      if (pJson.products?.[0]?.id && !productId) {
        setProductId(pJson.products[0].id);
      }
    }
  }, [productId, warehouseId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/v1/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId,
        warehouseId,
        direction,
        quantity: Number(quantity),
        notes,
      }),
    });
    if (res.ok) {
      setShowAdj(false);
      setNotes('');
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory Ledger</h1>
          <p className="text-sm text-slate-600">
            Every stock change is backed by an immutable inventory movement entry.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdj(true)}
          className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold px-4 py-2.5 rounded-lg cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
          Stock Adjustment
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-slate-900">
            Warehouse Stock Balances
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-2.5">Product</th>
                <th className="text-left px-4 py-2.5">Warehouse</th>
                <th className="text-right px-4 py-2.5">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {balances.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                    No stock balances recorded yet.
                  </td>
                </tr>
              ) : (
                balances.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {b.products?.name ?? 'Product'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {b.warehouses?.name ?? 'Warehouse'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {b.quantity}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-slate-900">
            Recent Stock Movements
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="text-left px-4 py-2.5">Product</th>
                <th className="text-left px-4 py-2.5">Type</th>
                <th className="text-right px-4 py-2.5">Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                    No movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.slice(0, 25).map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900">{m.products?.name ?? 'Product'}</div>
                      {m.notes && <div className="text-xs text-slate-500">{m.notes}</div>}
                    </td>
                    <td className="px-4 py-2.5 text-xs capitalize text-slate-600">
                      {m.movement_type.replace('_', ' ')}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                        Number(m.quantity_delta) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {Number(m.quantity_delta) > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdj && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleAdjust} className="bg-white rounded-xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Record Stock Adjustment</h2>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as 'in' | 'out')}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="in">Stock In (+)</option>
                <option value="out">Stock Out (-)</option>
              </select>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              required
              minLength={2}
              placeholder="Reason (e.g., Physical audit correction)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdj(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-300">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#0F4C81] text-white font-semibold">
                Apply Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
