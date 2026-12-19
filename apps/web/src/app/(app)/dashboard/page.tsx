import Link from 'next/link';
import Decimal from 'decimal.js';
import { formatINR } from '@techmithra/billing-core';
import { readLocalStore } from '@/lib/local/store';
import { requireTenantContext } from '@/lib/supabase/tenant';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CreditCard,
  FilePlus2,
  FileText,
  IndianRupee,
  Package,
  ShieldCheck,
  Users,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

const STATUS_PILL: Record<string, string> = {
  draft: 'bg-stone-100 text-stone-700',
  validated: 'bg-sky-50 text-sky-800',
  finalized: 'bg-[#e8f0ea] text-[#2e654b]',
  partially_paid: 'bg-amber-50 text-amber-800',
  paid: 'bg-emerald-50 text-emerald-800',
  overdue: 'bg-rose-50 text-rose-800',
  cancelled: 'bg-red-50 text-red-700',
};

export default async function DashboardPage() {
  const ctx = await requireTenantContext();
  const orgId = ctx.organization.id;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;

  let invoices: Array<{
    id: string;
    invoice_number: string | null;
    invoice_date: string;
    status: string;
    total_amount: number;
    balance_amount: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    customerName: string;
  }> = [];
  let purchases: Array<{ total_amount: number; paid_amount: number }> = [];
  let expenses: Array<{ amount: number }> = [];
  let lowStockItems: Array<{ id: string; name: string; quantity: number }> = [];

  if (ctx.mode === 'local' || !ctx.supabase) {
    const store = readLocalStore();
    invoices = store.invoices
      .filter((i) => i.organization_id === orgId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 100)
      .map((i) => {
        const cust = i.customer_id
          ? store.customers.find((c) => c.id === i.customer_id)
          : null;
        return {
          id: i.id,
          invoice_number: i.invoice_number,
          invoice_date: i.invoice_date,
          status: i.status,
          total_amount: i.total_amount,
          balance_amount: i.balance_amount,
          cgst_amount: i.cgst_amount,
          sgst_amount: i.sgst_amount,
          igst_amount: i.igst_amount,
          customerName: cust?.name ?? 'Walk-in Customer',
        };
      });

    purchases = store.purchases.filter(
      (p) => p.organization_id === orgId && p.status !== 'cancelled',
    );
    expenses = store.expenses.filter((e) => e.organization_id === orgId);
    lowStockItems = store.stock_balances
      .filter((b) => b.organization_id === orgId)
      .map((b) => {
        const p = store.products.find((x) => x.id === b.product_id);
        return {
          id: p?.id ?? b.id,
          name: p?.name ?? 'Product',
          quantity: b.quantity,
          minStock: p?.min_stock ?? 0,
        };
      })
      .filter((row) => row.quantity <= row.minStock);
  } else {
    const [invRes, purRes, expRes, stockRes] = await Promise.all([
      ctx.supabase
        .from('invoices')
        .select('id, invoice_number, invoice_date, status, total_amount, balance_amount, cgst_amount, sgst_amount, igst_amount, customers(name)')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(100),
      ctx.supabase
        .from('purchases')
        .select('total_amount, paid_amount, purchase_date')
        .eq('organization_id', orgId)
        .neq('status', 'cancelled'),
      ctx.supabase
        .from('expenses')
        .select('amount, expense_date')
        .eq('organization_id', orgId),
      ctx.supabase
        .from('stock_balances')
        .select('quantity, products(id, name, min_stock)')
        .eq('organization_id', orgId),
    ]);

    invoices = (invRes.data ?? []).map((inv) => {
      const cust = Array.isArray(inv.customers) ? inv.customers[0] : inv.customers;
      return {
        id: inv.id,
        invoice_number: inv.invoice_number,
        invoice_date: inv.invoice_date,
        status: inv.status,
        total_amount: inv.total_amount,
        balance_amount: inv.balance_amount,
        cgst_amount: inv.cgst_amount ?? 0,
        sgst_amount: inv.sgst_amount ?? 0,
        igst_amount: inv.igst_amount ?? 0,
        customerName: cust?.name ?? 'Walk-in Customer',
      };
    });
    purchases = purRes.data ?? [];
    expenses = expRes.data ?? [];
    lowStockItems = (stockRes.data ?? [])
      .map((row) => {
        const prod = Array.isArray(row.products) ? row.products[0] : row.products;
        return {
          id: prod?.id ?? 'item',
          name: prod?.name ?? 'Product',
          quantity: Number(row.quantity ?? 0),
          minStock: Number(prod?.min_stock ?? 0),
        };
      })
      .filter((row) => row.quantity <= row.minStock);
  }

  let salesToday = new Decimal(0);
  let monthlyRevenue = new Decimal(0);
  let receivables = new Decimal(0);
  let outputGstTotal = new Decimal(0);
  let finalizedCount = 0;

  for (const inv of invoices) {
    if (['finalized', 'partially_paid', 'paid', 'overdue'].includes(inv.status)) {
      finalizedCount += 1;
      receivables = receivables.plus(inv.balance_amount ?? 0);
      outputGstTotal = outputGstTotal
        .plus(inv.cgst_amount ?? 0)
        .plus(inv.sgst_amount ?? 0)
        .plus(inv.igst_amount ?? 0);
      if (inv.invoice_date === today) {
        salesToday = salesToday.plus(inv.total_amount ?? 0);
      }
      if (inv.invoice_date >= monthStart) {
        monthlyRevenue = monthlyRevenue.plus(inv.total_amount ?? 0);
      }
    }
  }

  let totalPurchases = new Decimal(0);
  let payables = new Decimal(0);
  for (const pur of purchases) {
    totalPurchases = totalPurchases.plus(pur.total_amount ?? 0);
    payables = payables.plus(new Decimal(pur.total_amount ?? 0).minus(pur.paid_amount ?? 0));
  }

  let totalExpenses = new Decimal(0);
  for (const exp of expenses) {
    totalExpenses = totalExpenses.plus(exp.amount ?? 0);
  }

  const weeklySales = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${today}T12:00:00`);
    date.setDate(date.getDate() - (6 - index));
    const key = date.toISOString().slice(0, 10);
    const value = invoices
      .filter(
        (invoice) =>
          invoice.invoice_date === key &&
          ['finalized', 'partially_paid', 'paid', 'overdue'].includes(invoice.status),
      )
      .reduce((sum, invoice) => sum.plus(invoice.total_amount ?? 0), new Decimal(0));
    return {
      date: key,
      label: date.toLocaleDateString('en-IN', { weekday: 'short' }),
      value: value.toNumber(),
    };
  });
  const weeklySalesMax = Math.max(...weeklySales.map((day) => day.value), 1);

  const kpis = [
    {
      label: "Today's Sales",
      value: formatINR(salesToday.toNumber()),
      sub: 'Finalized invoices today',
      icon: IndianRupee,
      iconTone: 'text-[#47765c] bg-[#e8f0ea]',
    },
    {
      label: 'Monthly Revenue',
      value: formatINR(monthlyRevenue.toNumber()),
      sub: `${finalizedCount} finalized total`,
      icon: ArrowUpRight,
      iconTone: 'text-[#47765c] bg-[#e8f0ea]',
    },
    {
      label: 'Customer Receivables',
      value: formatINR(receivables.toNumber()),
      sub: 'Open invoice balances',
      icon: ArrowDownLeft,
      iconTone: 'text-[#ad762b] bg-[#fbf2e3]',
    },
    {
      label: 'Output GST Liability',
      value: formatINR(outputGstTotal.toNumber()),
      sub: `Payables: ${formatINR(payables.toNumber())}`,
      icon: FileText,
      iconTone: 'text-[#5b6d92] bg-[#edf0f7]',
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-7">
      <section className="relative overflow-hidden rounded-[24px] bg-[#163a32] px-5 py-6 text-white shadow-[0_18px_40px_rgba(22,58,50,0.15)] sm:px-8 sm:py-7">
        <div className="pointer-events-none absolute -right-20 -top-32 h-80 w-80 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-4 -top-16 h-56 w-56 rounded-full border border-white/[0.08]" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6eb79]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d6eb79] shadow-[0_0_10px_rgba(214,235,121,.8)]" />
              Business overview
            </div>
            <h2 className="mt-4 text-[27px] font-semibold leading-tight tracking-[-0.045em] sm:text-[34px]">
              A clearer view of your business.
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#c0d2c7]">
              Keep sales, receivables, and GST activity moving from one calm workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/customers"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 text-xs font-semibold text-white hover:bg-white/[0.12]"
            >
              <Users className="h-4 w-4 text-[#d6eb79]" />
              Add customer
            </Link>
            <Link
              href="/invoices/new"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#d6eb79] px-4 text-xs font-bold text-[#17382f] shadow-sm hover:bg-[#e1f29a]"
            >
              <FilePlus2 className="h-4 w-4" />
              Create invoice
            </Link>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4" aria-label="Business metrics">
        {kpis.map((kpi) => (
          <article
            key={kpi.label}
            className="rounded-[18px] border border-[#e4e9e2] bg-white p-4.5 shadow-[0_8px_24px_rgba(29,45,36,0.035)] sm:p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#748178]">
                {kpi.label}
              </span>
              <span className={`grid h-9 w-9 place-items-center rounded-xl ${kpi.iconTone}`}>
                <kpi.icon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 text-[25px] font-semibold tracking-[-0.045em] text-[#1b2d25] tabular-nums">
              {kpi.value}
            </div>
            <div className="mt-1.5 text-[11px] text-[#89958d]">{kpi.sub}</div>
          </article>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <article className="rounded-[20px] border border-[#e4e9e2] bg-white p-5 shadow-[0_8px_24px_rgba(29,45,36,0.035)] sm:p-6 xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#89958d]">Sales activity</div>
              <h3 className="mt-1.5 text-lg font-semibold tracking-[-0.035em] text-[#23362d]">Last 7 days</h3>
            </div>
            <div className="rounded-xl bg-[#f3f6f1] px-3 py-2 text-right">
              <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#89958d]">This week</div>
              <div className="mt-0.5 text-sm font-semibold text-[#294b39] tabular-nums">
                {formatINR(weeklySales.reduce((sum, day) => sum + day.value, 0))}
              </div>
            </div>
          </div>
          <div className="mt-6 flex h-[154px] items-end justify-between gap-2 sm:gap-4" role="img" aria-label="Daily finalized invoice sales for the last seven days">
            {weeklySales.map((day) => {
              const height = day.value > 0 ? Math.max((day.value / weeklySalesMax) * 100, 8) : 4;
              return (
                <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2" key={day.date}>
                  <div className="flex h-full w-full items-end justify-center rounded-t-lg bg-[#f7f9f6]">
                    <div
                      className="w-[58%] min-w-4 rounded-t-[7px] bg-gradient-to-t from-[#315c45] to-[#90ae68] transition-[height] duration-500"
                      style={{ height: `${height}%` }}
                      title={`${day.label}: ${formatINR(day.value)}`}
                    />
                  </div>
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-[#89958d]">{day.label}</span>
                </div>
              );
            })}
          </div>
        </article>

        <article className="rounded-[20px] border border-[#e4e9e2] bg-white p-5 shadow-[0_8px_24px_rgba(29,45,36,0.035)] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#89958d]">Money out</div>
              <h3 className="mt-1.5 text-lg font-semibold tracking-[-0.035em] text-[#23362d]">Purchases &amp; expenses</h3>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#edf0e8] text-[#62794c]">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-5 divide-y divide-[#eef1ec]">
            <div className="flex items-center justify-between py-3">
              <span className="text-xs font-medium text-[#718078]">Purchases recorded</span>
              <span className="text-sm font-semibold text-[#283a31] tabular-nums">{formatINR(totalPurchases.toNumber())}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-xs font-medium text-[#718078]">Outstanding payables</span>
              <span className="text-sm font-semibold text-[#283a31] tabular-nums">{formatINR(payables.toNumber())}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-xs font-medium text-[#718078]">Expenses recorded</span>
              <span className="text-sm font-semibold text-[#283a31] tabular-nums">{formatINR(totalExpenses.toNumber())}</span>
            </div>
          </div>
          <Link href="/reports" className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-[#41674d] hover:text-[#203e2e]">
            Review financial reports <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </article>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <article className="overflow-hidden rounded-[20px] border border-[#e4e9e2] bg-white shadow-[0_8px_24px_rgba(29,45,36,0.035)] xl:col-span-2">
          <div className="flex items-center justify-between gap-3 border-b border-[#edf0eb] px-5 py-4 sm:px-6">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#89958d]">Activity</div>
              <h3 className="mt-1 text-base font-semibold tracking-[-0.025em] text-[#23362d]">Recent invoices</h3>
            </div>
            <Link href="/invoices" className="text-[11px] font-bold text-[#41674d] hover:text-[#203e2e]">View all <span aria-hidden="true">→</span></Link>
          </div>
          {invoices.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-[#edf3ec] text-[#4d7456]">
                <FileText className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#35483d]">Your first invoice starts here</p>
              <p className="mt-1 text-xs text-[#87948b]">Create an invoice to begin tracking your sales.</p>
              <Link href="/invoices/new" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#163a32] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#205747]">
                <FilePlus2 className="h-4 w-4" /> Create invoice
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] text-sm">
                <thead>
                  <tr>
                    <th className="px-5 py-3 text-left sm:px-6">Invoice</th>
                    <th className="px-4 py-3 text-left">Customer</th>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-5 py-3 text-right sm:px-6">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1ec]">
                  {invoices.slice(0, 7).map((invoice) => (
                    <tr key={invoice.id}>
                      <td className="px-5 py-3.5 text-xs font-bold text-[#41674d] sm:px-6">
                        <Link href={`/invoices/${invoice.id}`} className="hover:underline">
                          {invoice.invoice_number || 'Draft invoice'}
                        </Link>
                      </td>
                      <td className="max-w-[180px] truncate px-4 py-3.5 text-xs font-medium text-[#34463c]">{invoice.customerName}</td>
                      <td className="px-4 py-3.5 text-xs text-[#89958d] tabular-nums">{invoice.invoice_date}</td>
                      <td className="px-4 py-3.5">
                        <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold capitalize ${STATUS_PILL[invoice.status] ?? 'bg-stone-100 text-stone-700'}`}>
                          {invoice.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs font-semibold text-[#273a30] tabular-nums sm:px-6">
                        {formatINR(invoice.total_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>

        <article className="overflow-hidden rounded-[20px] border border-[#e4e9e2] bg-white shadow-[0_8px_24px_rgba(29,45,36,0.035)]">
          <div className="flex items-center justify-between gap-3 border-b border-[#edf0eb] px-5 py-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#89958d]">Stock control</div>
              <h3 className="mt-1 flex items-center gap-2 text-base font-semibold tracking-[-0.025em] text-[#23362d]">
                <AlertTriangle className="h-4 w-4 text-[#bd843c]" /> Low stock
              </h3>
            </div>
            <Link href="/inventory" className="text-[10px] font-bold text-[#41674d] hover:text-[#203e2e]">Inventory →</Link>
          </div>
          {lowStockItems.length === 0 ? (
            <div className="px-5 py-8">
              <div className="flex items-start gap-3 rounded-xl bg-[#f3f7f1] p-3.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-[#548060]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-[#344b3b]">Stock looks healthy</div>
                  <p className="mt-1 text-[10px] leading-4 text-[#7e8d82]">Tracked items are above their minimum levels.</p>
                </div>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-[#eef1ec]">
              {lowStockItems.slice(0, 6).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <span className="truncate text-xs font-semibold text-[#34463c]">{item.name}</span>
                  <span className="shrink-0 rounded-full bg-[#fbf1e5] px-2.5 py-1 text-[9px] font-bold text-[#a76b2d] tabular-nums">Qty {item.quantity}</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link href="/payments" className="group flex items-center justify-between rounded-[17px] border border-[#e4e9e2] bg-white px-5 py-4 shadow-[0_6px_18px_rgba(29,45,36,0.025)] hover:border-[#c8d6c7] hover:shadow-[0_10px_24px_rgba(29,45,36,0.06)]">
          <span className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf3ec] text-[#47765c]"><CreditCard className="h-4 w-4" /></span>
            <span><span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-[#89958d]">Quick action</span><span className="mt-1 block text-xs font-bold text-[#2a4034]">Record a customer payment</span></span>
          </span>
          <ArrowUpRight className="h-4 w-4 text-[#8fa093] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
        <Link href="/reports" className="group flex items-center justify-between rounded-[17px] border border-[#e4e9e2] bg-white px-5 py-4 shadow-[0_6px_18px_rgba(29,45,36,0.025)] hover:border-[#c8d6c7] hover:shadow-[0_10px_24px_rgba(29,45,36,0.06)]">
          <span className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf0f7] text-[#5b6d92]"><BarChart3 className="h-4 w-4" /></span>
            <span><span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-[#89958d]">Compliance</span><span className="mt-1 block text-xs font-bold text-[#2a4034]">Review GST summary and reports</span></span>
          </span>
          <ArrowUpRight className="h-4 w-4 text-[#8fa093] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      </section>
    </div>
  );
}
