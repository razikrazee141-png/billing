import { NextRequest, NextResponse } from 'next/server';
import { readLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireTenantContext();
    const { id } = await context.params;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const invoice = store.invoices.find(
        (i) => i.id === id && i.organization_id === ctx.organization.id,
      );
      if (!invoice) return apiError('Invoice not found', 404);
      const items = store.invoice_items
        .filter((it) => it.invoice_id === id && it.organization_id === ctx.organization.id)
        .sort((a, b) => a.line_index - b.line_index);
      const payments = store.payments.filter(
        (p) => p.invoice_id === id && p.organization_id === ctx.organization.id,
      );
      return NextResponse.json({
        invoice,
        items,
        payments,
        organization: ctx.organization,
      });
    }

    const [{ data: invoice, error }, { data: items }, { data: allocations }] = await Promise.all([
      ctx.supabase
        .from('invoices')
        .select('*, customers(*)')
        .eq('id', id)
        .eq('organization_id', ctx.organization.id)
        .maybeSingle(),
      ctx.supabase
        .from('invoice_items')
        .select('*')
        .eq('invoice_id', id)
        .eq('organization_id', ctx.organization.id)
        .order('line_index', { ascending: true }),
      ctx.supabase
        .from('payment_allocations')
        .select('id, amount, created_at, payments(payment_date, payment_method, reference)')
        .eq('invoice_id', id)
        .eq('organization_id', ctx.organization.id),
    ]);

    if (error || !invoice) return apiError('Invoice not found', 404);
    return NextResponse.json({
      invoice,
      items: items ?? [],
      payments: allocations ?? [],
      organization: ctx.organization,
    });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to fetch invoice', 500);
  }
}
