'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@techmithra/billing-core';
import { Plus } from 'lucide-react';

interface ExpenseRow {
  id: string;
  expense_date: string;
  payment_method: string;
  amount: number;
  description: string;
  expense_categories?: { name: string } | null;
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [showAdd, setShowAdd] = useState(false);

  const [categoryId, setCategoryId] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/v1/expenses');
    if (res.ok) {
      const json = await res.json();
      setExpenses(json.expenses ?? []);
      setCategories(json.categories ?? []);
      if (json.categories?.[0]?.id && !categoryId) {
        setCategoryId(json.categories[0].id);
      }
    }
  }, [categoryId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/v1/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: categoryId || null,
        expenseDate,
        paymentMethod,
        amount: Number(amount),
        description,
      }),
    });
    if (res.ok) {
      setShowAdd(false);
      setAmount('');
      setDescription('');
      await load();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expenses</h1>
          <p className="text-sm text-slate-600">Track rent, salaries, logistics, and operational overheads.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-sm font-semibold px-4 py-2.5 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Expense
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-5 py-3">Date</th>
              <th className="text-left px-4 py-3">Category</th>
              <th className="text-left px-4 py-3">Description</th>
              <th className="text-left px-4 py-3">Method</th>
              <th className="text-right px-5 py-3">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {expenses.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                  No expenses recorded yet.
                </td>
              </tr>
            ) : (
              expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="px-5 py-3 tabular-nums text-slate-600">{ex.expense_date}</td>
                  <td className="px-4 py-3 text-slate-700">{ex.expense_categories?.name ?? 'General'}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{ex.description}</td>
                  <td className="px-4 py-3 uppercase text-xs text-slate-600">{ex.payment_method}</td>
                  <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatINR(ex.amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Record Expense</h2>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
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
              required
              placeholder="Description *"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-300">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#0F4C81] text-white font-semibold">
                Save Expense
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
