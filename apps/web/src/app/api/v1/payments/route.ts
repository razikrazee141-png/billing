import { NextRequest, NextResponse } from 'next/server';
import Decimal from 'decimal.js';
import { recordPaymentSchema } from '@techmithra/validation';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET() {
  try {
    const ctx = await requireTenantContext();

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const payments = store.payments
        .filter((p) => p.organization_id === ctx.organization.id)
        .sort((a, b) => b.payment_date.localeCompare(a.payment_date))
        .map((p) => {
          const cust = p.customer_id
            ? store.customers.find((c) => c.id === p.customer_id)
            : null;
          const sup = p.supplier_id
            ? store.suppliers.find((s) => s.id === p.supplier_id)
            : null;
          return {
            ...p,
            customers: cust ? { name: cust.name } : null,
            suppliers: sup ? { name: sup.name } : null,
          };
        });
      return NextResponse.json({ payments });
    }

    const { data, error } = await ctx.supabase
      .from('payments')
      .select('*, customers(name), suppliers(name)')
      .eq('organization_id', ctx.organization.id)
      .order('payment_date', { ascending: false })
      .limit(150);

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ payments: data ?? [] });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to load payments', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('payment:record');
    const body = await request.json();
    const parsed = recordPaymentSchema.safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    const d = parsed.data;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const paymentId = newUuid();
      let allocatedAmount = 0;

      if (d.invoiceId) {
        const inv = store.invoices.find(
          (i) => i.id === d.invoiceId && i.organization_id === ctx.organization.id,
        );
        if (!inv) return apiError('Target invoice not found in organization', 404);
        if (['draft', 'validated', 'cancelled'].includes(inv.status)) {
          return apiError('Payments can only be allocated to finalized invoices', 400);
        }

        const allocDec = Decimal.min(new Decimal(d.amount), new Decimal(inv.balance_amount));
        allocatedAmount = allocDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
        if (allocatedAmount > 0) {
          inv.paid_amount = new Decimal(inv.paid_amount)
            .plus(allocatedAmount)
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber();
          inv.balance_amount = Decimal.max(
            new Decimal(inv.total_amount).minus(inv.paid_amount),
            0,
          )
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber();
          inv.status = inv.balance_amount === 0 ? 'paid' : 'partially_paid';
        }
      }

      store.payments.push({
        id: paymentId,
        organization_id: ctx.organization.id,
        party_type: d.partyType,
        customer_id: d.customerId ?? null,
        supplier_id: d.supplierId ?? null,
        invoice_id: d.invoiceId ?? null,
        payment_date: d.paymentDate,
        payment_method: d.paymentMethod,
        amount: d.amount,
        allocated_amount: allocatedAmount,
        reference: d.reference ?? null,
        notes: d.notes ?? null,
        created_at: new Date().toISOString(),
      });

      writeLocalStore(store);
      return NextResponse.json({ paymentId }, { status: 201 });
    }

    const { data: paymentId, error } = await ctx.supabase.rpc('record_and_allocate_payment', {
      p_org_id: ctx.organization.id,
      p_party_type: d.partyType,
      p_customer_id: d.customerId ?? null,
      p_supplier_id: d.supplierId ?? null,
      p_invoice_id: d.invoiceId ?? null,
      p_payment_date: d.paymentDate,
      p_payment_method: d.paymentMethod,
      p_amount: d.amount,
      p_reference: d.reference ?? null,
      p_notes: d.notes ?? null,
    });

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ paymentId }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to record payment', 500);
  }
}
