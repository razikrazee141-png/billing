'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@techmithra/billing-core';
import { Download } from 'lucide-react';

interface ReportSummary {
  invoiceCount: number;
  totalSales: string;
  totalTaxableSales: string;
  outputGst: {
    cgst: string;
    sgst: string;
    igst: string;
    cess: string;
    total: string;
  };
  totalPurchases: string;
  inputTaxCredit: string;
  totalExpenses: string;
  receivables: string;
  payables: string;
  estimatedProfit: string;
  stockValuation: string;
  lowStockCount: number;
}

interface ReportInvoiceRow {
  invoice_number: string | null;
  invoice_date: string;
  invoice_type: string;
  status: string;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_amount: number;
}

export default function ReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [invoices, setInvoices] = useState<ReportInvoiceRow[]>([]);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const res = await fetch(`/api/v1/reports/summary?${params.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setSummary(json.summary);
      setInvoices(json.invoices ?? []);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  function exportCsv() {
    const headers = [
      'Invoice Number',
      'Date',
      'Type',
      'Status',
      'Taxable',
      'CGST',
      'SGST',
      'IGST',
      'Total',
    ];
    const rows = invoices.map((i) => [
      i.invoice_number ?? 'DRAFT',
      i.invoice_date,
      i.invoice_type,
      i.status,
      i.taxable_amount,
      i.cgst_amount,
      i.sgst_amount,
      i.igst_amount,
      i.total_amount,
    ]);
    const csv = [headers, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `techmithra-gst-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Business &amp; GST Reports</h1>
          <p className="text-sm text-slate-600">
            Reconciliation and preparation summaries for Sales, Purchases, Stock, and GST.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export Sales CSV
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">From Date</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">To Date</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Total Sales</div>
              <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(summary.totalSales)}
              </div>
              <div className="text-xs text-slate-500 mt-1">{summary.invoiceCount} finalized invoices</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Output GST</div>
              <div className="mt-2 text-2xl font-bold text-[#0F4C81] tabular-nums">
                {formatINR(summary.outputGst.total)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                CGST {formatINR(summary.outputGst.cgst)} • SGST {formatINR(summary.outputGst.sgst)} • IGST{' '}
                {formatINR(summary.outputGst.igst)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Input Tax Credit (Purchases)</div>
              <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
                {formatINR(summary.inputTaxCredit)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Purchases: {formatINR(summary.totalPurchases)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Estimated P&amp;L</div>
              <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(summary.estimatedProfit)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Stock Value: {formatINR(summary.stockValuation)}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            Note: GST reports are designed as reconciliation and return-preparation summaries. Verify figures with your GST practitioner prior to statutory filing.
          </div>
        </>
      )}
    </div>
  );
}
