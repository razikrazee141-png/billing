import { NextRequest, NextResponse } from 'next/server';
import Decimal from 'decimal.js';
import { readLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('report:view_financial');
    const from = request.nextUrl.searchParams.get('from');
    const to = request.nextUrl.searchParams.get('to');

    let invoices: Array<{
      id: string;
      invoice_number: string | null;
      invoice_date: string;
      invoice_type: string;
      status: string;
      taxable_amount: number;
      cgst_amount: number;
      sgst_amount: number;
      igst_amount: number;
      cess_amount: number;
      total_amount: number;
      paid_amount: number;
      balance_amount: number;
    }> = [];
    let purchases: Array<{
      taxable_amount: number;
      cgst_amount: number;
      sgst_amount: number;
      igst_amount: number;
      total_amount: number;
      paid_amount: number;
    }> = [];
    let expenses: Array<{ amount: number }> = [];
    let stockEntries: Array<{ quantity: number; purchasePrice: number; minStock: number }> = [];

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const orgId = ctx.organization.id;
      invoices = store.invoices
        .filter((i) => i.organization_id === orgId)
        .filter((i) => ['finalized', 'partially_paid', 'paid', 'overdue'].includes(i.status))
        .filter((i) => (!from || i.invoice_date >= from) && (!to || i.invoice_date <= to));

      purchases = store.purchases
        .filter((p) => p.organization_id === orgId && p.status !== 'cancelled')
        .filter((p) => (!from || p.purchase_date >= from) && (!to || p.purchase_date <= to));

      expenses = store.expenses
        .filter((e) => e.organization_id === orgId)
        .filter((e) => (!from || e.expense_date >= from) && (!to || e.expense_date <= to));

      stockEntries = store.stock_balances
        .filter((b) => b.organization_id === orgId)
        .map((b) => {
          const p = store.products.find((x) => x.id === b.product_id);
          return {
            quantity: b.quantity,
            purchasePrice: p?.purchase_price ?? 0,
            minStock: p?.min_stock ?? 0,
          };
        });
    } else {
      let invQuery = ctx.supabase
        .from('invoices')
        .select('id, invoice_number, invoice_date, invoice_type, status, taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, total_amount, paid_amount, balance_amount')
        .eq('organization_id', ctx.organization.id)
        .in('status', ['finalized', 'partially_paid', 'paid', 'overdue']);

      let purQuery = ctx.supabase
        .from('purchases')
        .select('id, purchase_date, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount, paid_amount')
        .eq('organization_id', ctx.organization.id)
        .neq('status', 'cancelled');

      let expQuery = ctx.supabase
        .from('expenses')
        .select('id, expense_date, amount')
        .eq('organization_id', ctx.organization.id);

      if (from) {
        invQuery = invQuery.gte('invoice_date', from);
        purQuery = purQuery.gte('purchase_date', from);
        expQuery = expQuery.gte('expense_date', from);
      }
      if (to) {
        invQuery = invQuery.lte('invoice_date', to);
        purQuery = purQuery.lte('purchase_date', to);
        expQuery = expQuery.lte('expense_date', to);
      }

      const [invRes, purRes, expRes, stockRes] = await Promise.all([
        invQuery,
        purQuery,
        expQuery,
        ctx.supabase
          .from('stock_balances')
          .select('quantity, products(purchase_price, min_stock)')
          .eq('organization_id', ctx.organization.id),
      ]);

      invoices = invRes.data ?? [];
      purchases = purRes.data ?? [];
      expenses = expRes.data ?? [];
      stockEntries = (stockRes.data ?? []).map((row) => {
        const prod = Array.isArray(row.products) ? row.products[0] : row.products;
        return {
          quantity: Number(row.quantity ?? 0),
          purchasePrice: Number(prod?.purchase_price ?? 0),
          minStock: Number(prod?.min_stock ?? 0),
        };
      });
    }

    let totalSales = new Decimal(0);
    let totalTaxableSales = new Decimal(0);
    let cgstOut = new Decimal(0);
    let sgstOut = new Decimal(0);
    let igstOut = new Decimal(0);
    let cessOut = new Decimal(0);
    let receivables = new Decimal(0);

    for (const inv of invoices) {
      totalSales = totalSales.plus(inv.total_amount ?? 0);
      totalTaxableSales = totalTaxableSales.plus(inv.taxable_amount ?? 0);
      cgstOut = cgstOut.plus(inv.cgst_amount ?? 0);
      sgstOut = sgstOut.plus(inv.sgst_amount ?? 0);
      igstOut = igstOut.plus(inv.igst_amount ?? 0);
      cessOut = cessOut.plus(inv.cess_amount ?? 0);
      receivables = receivables.plus(inv.balance_amount ?? 0);
    }

    let totalPurchases = new Decimal(0);
    let inputTaxCredit = new Decimal(0);
    let payables = new Decimal(0);
    for (const pur of purchases) {
      totalPurchases = totalPurchases.plus(pur.total_amount ?? 0);
      inputTaxCredit = inputTaxCredit
        .plus(pur.cgst_amount ?? 0)
        .plus(pur.sgst_amount ?? 0)
        .plus(pur.igst_amount ?? 0);
      payables = payables.plus(new Decimal(pur.total_amount ?? 0).minus(pur.paid_amount ?? 0));
    }

    let totalExpenses = new Decimal(0);
    for (const exp of expenses) {
      totalExpenses = totalExpenses.plus(exp.amount ?? 0);
    }

    let stockValuation = new Decimal(0);
    let lowStockCount = 0;
    for (const row of stockEntries) {
      const qty = new Decimal(row.quantity ?? 0);
      const cost = new Decimal(row.purchasePrice ?? 0);
      if (qty.gt(0)) {
        stockValuation = stockValuation.plus(qty.times(cost));
      }
      if (qty.lte(row.minStock ?? 0)) {
        lowStockCount += 1;
      }
    }

    const estimatedProfit = totalTaxableSales.minus(totalPurchases).minus(totalExpenses);

    return NextResponse.json({
      summary: {
        invoiceCount: invoices.length,
        totalSales: totalSales.toFixed(2),
        totalTaxableSales: totalTaxableSales.toFixed(2),
        outputGst: {
          cgst: cgstOut.toFixed(2),
          sgst: sgstOut.toFixed(2),
          igst: igstOut.toFixed(2),
          cess: cessOut.toFixed(2),
          total: cgstOut.plus(sgstOut).plus(igstOut).plus(cessOut).toFixed(2),
        },
        totalPurchases: totalPurchases.toFixed(2),
        inputTaxCredit: inputTaxCredit.toFixed(2),
        totalExpenses: totalExpenses.toFixed(2),
        receivables: receivables.toFixed(2),
        payables: payables.toFixed(2),
        estimatedProfit: estimatedProfit.toFixed(2),
        stockValuation: stockValuation.toFixed(2),
        lowStockCount,
      },
      invoices,
    });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to generate financial reports', 500);
  }
}
