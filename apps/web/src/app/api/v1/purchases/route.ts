import { NextRequest, NextResponse } from 'next/server';
import Decimal from 'decimal.js';
import { z } from 'zod';
import { recordLocalInventoryMovement } from '@/lib/local/operations';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

const createPurchaseSchema = z.object({
  supplierId: z.string().uuid().optional().nullable(),
  warehouseId: z.string().uuid().optional().nullable(),
  supplierInvoiceNumber: z.string().trim().max(80).optional().nullable(),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isInterState: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid().optional().nullable(),
        description: z.string().trim().min(1).max(200),
        quantity: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0),
        gstRate: z.coerce.number().min(0).max(100).default(18),
      }),
    )
    .min(1),
});

export async function GET() {
  try {
    const ctx = await requireTenantContext();

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const purchases = store.purchases
        .filter((p) => p.organization_id === ctx.organization.id)
        .sort((a, b) => b.purchase_date.localeCompare(a.purchase_date))
        .map((p) => {
          const sup = p.supplier_id
            ? store.suppliers.find((s) => s.id === p.supplier_id)
            : null;
          return {
            ...p,
            suppliers: sup ? { id: sup.id, name: sup.name, gstin: sup.gstin } : null,
          };
        });
      return NextResponse.json({ purchases });
    }

    const { data, error } = await ctx.supabase
      .from('purchases')
      .select('*, suppliers(id, name, gstin)')
      .eq('organization_id', ctx.organization.id)
      .order('purchase_date', { ascending: false })
      .limit(100);
    if (error) return apiError(error.message, 400);
    return NextResponse.json({ purchases: data ?? [] });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to fetch purchases', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('purchase:manage');
    const body = await request.json();
    const parsed = createPurchaseSchema.safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    const d = parsed.data;
    const warehouseId = d.warehouseId || ctx.defaultWarehouseId;
    const purchaseNumber = `PUR-${Date.now().toString().slice(-6)}`;

    let taxableSum = new Decimal(0);
    let taxSum = new Decimal(0);
    const computedItems = d.items.map((item) => {
      const qty = new Decimal(item.quantity);
      const cost = new Decimal(item.unitCost);
      const rate = new Decimal(item.gstRate);
      const taxable = qty.times(cost).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const tax = taxable.times(rate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      taxableSum = taxableSum.plus(taxable);
      taxSum = taxSum.plus(tax);
      return {
        productId: item.productId ?? null,
        description: item.description,
        quantity: qty.toNumber(),
        unitCost: cost.toFixed(2),
        gstRate: rate.toFixed(2),
        taxableValue: taxable.toFixed(2),
        taxAmount: tax.toFixed(2),
        lineTotal: taxable.plus(tax).toFixed(2),
      };
    });

    const cgst = d.isInterState ? new Decimal(0) : taxSum.div(2).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const sgst = d.isInterState ? new Decimal(0) : taxSum.minus(cgst).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const igst = d.isInterState ? taxSum : new Decimal(0);
    const total = taxableSum.plus(taxSum);

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const purchaseId = newUuid();
      const purchase = {
        id: purchaseId,
        organization_id: ctx.organization.id,
        supplier_id: d.supplierId ?? null,
        warehouse_id: warehouseId,
        purchase_number: purchaseNumber,
        supplier_invoice_number: d.supplierInvoiceNumber || null,
        purchase_date: d.purchaseDate,
        status: 'recorded',
        taxable_amount: taxableSum.toNumber(),
        cgst_amount: cgst.toNumber(),
        sgst_amount: sgst.toNumber(),
        igst_amount: igst.toNumber(),
        total_amount: total.toNumber(),
        paid_amount: 0,
        notes: d.notes || null,
        created_at: new Date().toISOString(),
      };
      store.purchases.push(purchase);

      if (warehouseId) {
        for (const it of computedItems) {
          if (!it.productId) continue;
          recordLocalInventoryMovement(store, {
            organizationId: ctx.organization.id,
            productId: it.productId,
            warehouseId,
            movementType: 'purchase_in',
            quantityDelta: it.quantity,
            unitCost: Number(it.unitCost),
            referenceType: 'purchase',
            referenceId: purchaseId,
            notes: `Purchase ${purchaseNumber}`,
          });
        }
      }

      writeLocalStore(store);
      return NextResponse.json({ purchase }, { status: 201 });
    }

    const { data: purchase, error } = await ctx.supabase
      .from('purchases')
      .insert({
        organization_id: ctx.organization.id,
        supplier_id: d.supplierId ?? null,
        warehouse_id: warehouseId,
        purchase_number: purchaseNumber,
        supplier_invoice_number: d.supplierInvoiceNumber || null,
        purchase_date: d.purchaseDate,
        status: 'recorded',
        taxable_amount: taxableSum.toFixed(2),
        cgst_amount: cgst.toFixed(2),
        sgst_amount: sgst.toFixed(2),
        igst_amount: igst.toFixed(2),
        total_amount: total.toFixed(2),
        notes: d.notes || null,
        created_by: ctx.user.id,
      })
      .select()
      .single();

    if (error || !purchase) return apiError(error?.message ?? 'Failed to record purchase', 400);

    await ctx.supabase.from('purchase_items').insert(
      computedItems.map((it) => ({
        organization_id: ctx.organization.id,
        purchase_id: purchase.id,
        product_id: it.productId,
        description: it.description,
        quantity: it.quantity,
        unit_cost: it.unitCost,
        gst_rate: it.gstRate,
        taxable_value: it.taxableValue,
        tax_amount: it.taxAmount,
        line_total: it.lineTotal,
      })),
    );

    if (warehouseId) {
      for (const it of computedItems) {
        if (!it.productId) continue;
        await ctx.supabase.rpc('record_inventory_movement', {
          p_org_id: ctx.organization.id,
          p_product_id: it.productId,
          p_warehouse_id: warehouseId,
          p_movement_type: 'purchase_in',
          p_quantity_delta: it.quantity,
          p_unit_cost: Number(it.unitCost),
          p_reference_type: 'purchase',
          p_reference_id: purchase.id,
          p_notes: `Purchase ${purchaseNumber}`,
        });
      }
    }

    return NextResponse.json({ purchase }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to record purchase', 500);
  }
}
