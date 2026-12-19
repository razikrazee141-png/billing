'use client';

import { useEffect, useState } from 'react';
import { INDIAN_STATES, ROLE_PERMISSIONS } from '@techmithra/billing-core';

export default function SettingsPage() {
  const [name, setName] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('29');
  const [invoicePrefix, setInvoicePrefix] = useState('TM');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [terms, setTerms] = useState('');
  const [planName, setPlanName] = useState('Free');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const [bizRes, subRes] = await Promise.all([
        fetch('/api/v1/businesses/current'),
        fetch('/api/v1/subscriptions/current'),
      ]);
      if (bizRes.ok) {
        const { organization: org } = await bizRes.json();
        if (org) {
          setName(org.name ?? '');
          setGstin(org.gstin ?? '');
          setStateCode(org.state_code ?? '29');
          setInvoicePrefix(org.invoice_prefix ?? 'TM');
          setBankName(org.bank_name ?? '');
          setBankAccountNumber(org.bank_account_number ?? '');
          setBankIfsc(org.bank_ifsc ?? '');
          setUpiId(org.upi_id ?? '');
          setTerms(org.terms_and_conditions ?? '');
        }
      }
      if (subRes.ok) {
        const s = await subRes.json();
        if (s.subscription?.plans?.name) {
          setPlanName(s.subscription.plans.name);
        }
      }
    }
    load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    const res = await fetch('/api/v1/businesses/current', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        gstin: gstin || null,
        stateCode,
        invoicePrefix,
        bankName: bankName || null,
        bankAccountNumber: bankAccountNumber || null,
        bankIfsc: bankIfsc || null,
        upiId: upiId || null,
        termsAndConditions: terms || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? 'Failed to update settings');
      return;
    }
    setSavedMsg('Business settings saved.');
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Business &amp; SaaS Settings</h1>
        <p className="text-sm text-slate-600">
          Update GST details, bank &amp; UPI info for invoices, and inspect your active plan.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold uppercase text-slate-500">Current Subscription</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5">{planName} Plan</div>
        </div>
        <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
          Active
        </span>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-semibold text-slate-900">Business Profile &amp; Bank Details</h2>
        {error && <div className="p-3 rounded bg-red-50 text-xs text-red-700">{error}</div>}
        {savedMsg && <div className="p-3 rounded bg-emerald-50 text-xs text-emerald-800">{savedMsg}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Business Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN</label>
            <input
              type="text"
              maxLength={15}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">State</label>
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
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Prefix</label>
            <input
              type="text"
              maxLength={12}
              value={invoicePrefix}
              onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Name</label>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Account Number</label>
            <input
              type="text"
              value={bankAccountNumber}
              onChange={(e) => setBankAccountNumber(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">IFSC Code</label>
            <input
              type="text"
              value={bankIfsc}
              onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">UPI ID</label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="business@upi"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Default Terms &amp; Conditions
            </label>
            <textarea
              rows={2}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold cursor-pointer"
        >
          Save Settings
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-semibold text-slate-900 mb-3">Role-Based Access Control (RBAC) Matrix</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {Object.entries(ROLE_PERMISSIONS).map(([roleName, perms]) => (
            <div key={roleName} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="font-bold text-slate-800 capitalize mb-1">
                {roleName.replace('_', ' ')}
              </div>
              <div className="text-slate-600">{perms.join(', ')}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
