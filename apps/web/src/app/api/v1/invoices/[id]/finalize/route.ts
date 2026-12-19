import { NextRequest, NextResponse } from 'next/server';
import { finalizeLocalInvoice } from '@/lib/local/operations';
import { readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireTenantContext('invoice:finalize');
    const { id } = await context.params;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const invoiceNumber = finalizeLocalInvoice(store, id, ctx.organization.id);
      writeLocalStore(store);
      return NextResponse.json({ invoiceId: id, invoiceNumber, status: 'finalized' });
    }

    const { data: invoiceNumber, error } = await ctx.supabase.rpc('finalize_invoice', {
      p_invoice_id: id,
    });

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ invoiceId: id, invoiceNumber, status: 'finalized' });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    const msg = err instanceof Error ? err.message : 'Failed to finalize invoice';
    return apiError(msg, 400);
  }
}
