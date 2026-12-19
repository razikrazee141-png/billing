'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatINR } from '@techmithra/billing-core';
import { FilePlus2, Search } from 'lucide-react';

interface InvoiceRow {
  id: string;
  invoice_number: string | null;
  invoice_type: string;
  invoice_date: string;
  status: string;
  total_amount: number;
  balance_amount: number;
  customers?: { name: string; gstin?: string | null } | null;
}

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700',
  validated: 'bg-sky-100 text-sky-800',
  finalized: 'bg-blue-100 text-blue-800',
  partially_paid: 'bg-amber-100 text-amber-800',
  paid: 'bg-emerald-100 text-emerald-800',
  overdue: 'bg-rose-100 text-rose-800',
  cancelled: 'bg-red-100 text-red-700 line-through',
};

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('q', search.trim());
      const res = await fetch(`/api/v1/invoices?${params.toString()}`);
      if (res.ok && active) {
        const json = await res.json();
        setInvoices(json.invoices ?? []);
      }
      if (active) setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [statusFilter, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-600">
            Manage Tax Invoices, Bills of Supply, Proforma, and Credit/Debit Notes.
          </p>
        </div>
        <Link
          href="/invoices/new"
          className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold px-4 py-2.5 rounded-lg"
        >
          <FilePlus2 className="w-4 h-4" />
          New Invoice
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice number..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['all', 'draft', 'finalized', 'partially_paid', 'paid', 'cancelled'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0F4C81] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching invoices found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-5 py-3">Number</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Balance</th>
                  <th className="text-right px-5 py-3">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-semibold text-[#0F4C81]">
                      <Link href={`/invoices/${inv.id}`}>
                        {inv.invoice_number || 'DRAFT'}
                      </Link>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600">
                      {inv.invoice_type.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-slate-800">
                      {inv.customers?.name ?? 'Walk-in Customer'}
                    </td>
                    <td className="px-4 py-3 text-slate-500 tabular-nums">{inv.invoice_date}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                          STATUS_BADGE[inv.status] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {inv.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                      {formatINR(inv.balance_amount)}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">
                      {formatINR(inv.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
