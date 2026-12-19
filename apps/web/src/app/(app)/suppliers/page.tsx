'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  extractStateCodeFromGstin,
  getStateName,
  INDIAN_STATES,
} from '@techmithra/billing-core';
import { Plus } from 'lucide-react';

interface SupplierRow {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
  state_code: string;
  address: string | null;
}

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('29');
  const [address, setAddress] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/v1/suppliers');
    if (res.ok) {
      const json = await res.json();
      setSuppliers(json.suppliers ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/v1/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, phone: phone || null, gstin: gstin || null, stateCode, address: address || null }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Failed to add supplier');
      return;
    }
    setShowAdd(false);
    setName('');
    setPhone('');
    setGstin('');
    setAddress('');
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Suppliers</h1>
          <p className="text-sm text-slate-600">Vendors and wholesalers for purchase bills.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold px-4 py-2.5 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Supplier
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-5 py-3">Supplier</th>
              <th className="text-left px-4 py-3">Phone</th>
              <th className="text-left px-4 py-3">GSTIN</th>
              <th className="text-left px-4 py-3">State</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {suppliers.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-slate-500">
                  No suppliers added yet.
                </td>
              </tr>
            ) : (
              suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">{s.name}</td>
                  <td className="px-4 py-3 text-slate-600">{s.phone || '-'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{s.gstin || '-'}</td>
                  <td className="px-4 py-3 text-slate-600">{getStateName(s.state_code)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Add Supplier</h2>
            {error && <div className="p-2.5 rounded bg-red-50 text-xs text-red-700">{error}</div>}
            <input
              type="text"
              required
              placeholder="Supplier Name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              maxLength={15}
              placeholder="GSTIN"
              value={gstin}
              onChange={(e) => {
                const up = e.target.value.toUpperCase();
                setGstin(up);
                const det = extractStateCodeFromGstin(up);
                if (det) setStateCode(det);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
            <select
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-300">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#0F4C81] text-white font-semibold">
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
