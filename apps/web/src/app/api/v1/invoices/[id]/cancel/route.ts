import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordLocalInventoryMovement } from '@/lib/local/operations';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

const cancelSchema = z.object({
  reason: z.string().trim().min(3, 'Cancellation reason is required').max(300),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireTenantContext('invoice:cancel');
    const { id } = await context.params;
    const body = await request.json();
    const parsed = cancelSchema.safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const inv = store.invoices.find(
        (i) => i.id === id && i.organization_id === ctx.organization.id,
      );
      if (!inv) return apiError('Invoice not found', 404);
      if (inv.status === 'cancelled') return apiError('Invoice is already cancelled', 400);
      if (['draft', 'validated'].includes(inv.status)) {
        return apiError('Draft invoices can be edited or deleted directly', 400);
      }

      const creditNoteId = newUuid();
      store.credit_notes.push({
        id: creditNoteId,
        organization_id: ctx.organization.id,
        invoice_id: inv.id,
        note_number: `CN-${inv.invoice_number ?? inv.id.slice(0, 8)}`,
        reason: parsed.data.reason,
        total_amount: inv.total_amount,
        created_at: new Date().toISOString(),
      });

      const whId =
        inv.warehouse_id ||
        store.warehouses.find((w) => w.organization_id === ctx.organization.id && w.is_default)
          ?.id;

      if (whId && ['tax_invoice', 'bill_of_supply', 'non_gst'].includes(inv.invoice_type)) {
        const items = store.invoice_items.filter((it) => it.invoice_id === inv.id);
        for (const it of items) {
          if (!it.product_id) continue;
          const prod = store.products.find((p) => p.id === it.product_id);
          if (prod && prod.track_inventory) {
            recordLocalInventoryMovement(store, {
              organizationId: ctx.organization.id,
              productId: it.product_id,
              warehouseId: whId,
              movementType: 'sale_return_in',
              quantityDelta: it.quantity,
              referenceType: 'credit_note',
              referenceId: creditNoteId,
              notes: `Cancelled invoice ${inv.invoice_number ?? ''}`,
            });
          }
        }
      }

      inv.status = 'cancelled';
      inv.balance_amount = 0;
      inv.cancelled_at = new Date().toISOString();
      inv.cancellation_reason = parsed.data.reason;
      writeLocalStore(store);

      return NextResponse.json({ invoiceId: id, creditNoteId, status: 'cancelled' });
    }

    const { data: creditNoteId, error } = await ctx.supabase.rpc(
      'cancel_invoice_with_credit_note',
      {
        p_invoice_id: id,
        p_reason: parsed.data.reason,
      },
    );

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ invoiceId: id, creditNoteId, status: 'cancelled' });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to cancel invoice', 500);
  }
}
