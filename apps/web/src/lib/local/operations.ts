import { getIndianFinancialYear } from '@techmithra/billing-core';
import Decimal from 'decimal.js';
import {
  newUuid,
  type LocalStoreData,
} from './store';

export function recordLocalInventoryMovement(
  store: LocalStoreData,
  params: {
    organizationId: string;
    productId: string;
    warehouseId: string;
    movementType: string;
    quantityDelta: number;
    unitCost?: number | null;
    referenceType?: string | null;
    referenceId?: string | null;
    notes?: string | null;
  },
) {
  const movementId = newUuid();
  store.inventory_movements.push({
    id: movementId,
    organization_id: params.organizationId,
    product_id: params.productId,
    warehouse_id: params.warehouseId,
    movement_type: params.movementType,
    quantity_delta: params.quantityDelta,
    unit_cost: params.unitCost ?? null,
    reference_type: params.referenceType ?? null,
    reference_id: params.referenceId ?? null,
    notes: params.notes ?? null,
    created_at: new Date().toISOString(),
  });

  const existing = store.stock_balances.find(
    (b) =>
      b.organization_id === params.organizationId &&
      b.product_id === params.productId &&
      b.warehouse_id === params.warehouseId,
  );
  if (existing) {
    existing.quantity = new Decimal(existing.quantity)
      .plus(params.quantityDelta)
      .toNumber();
    existing.updated_at = new Date().toISOString();
  } else {
    store.stock_balances.push({
      id: newUuid(),
      organization_id: params.organizationId,
      product_id: params.productId,
      warehouse_id: params.warehouseId,
      quantity: params.quantityDelta,
      updated_at: new Date().toISOString(),
    });
  }

  return movementId;
}

export function finalizeLocalInvoice(store: LocalStoreData, invoiceId: string, orgId: string): string {
  const inv = store.invoices.find(
    (i) => i.id === invoiceId && i.organization_id === orgId,
  );
  if (!inv) throw new Error('Invoice not found');
  if (!['draft', 'validated'].includes(inv.status)) {
    throw new Error(`Invoice is already finalized or cancelled (${inv.status})`);
  }

  const org = store.organizations.find((o) => o.id === orgId);
  const prefix = org?.invoice_prefix || 'TM';
  const fyStart = org?.financial_year_start_month ?? 4;
  const fy = getIndianFinancialYear(inv.invoice_date, fyStart);

  let seq = store.invoice_sequences.find(
    (s) =>
      s.organization_id === orgId &&
      s.branch_id === inv.branch_id &&
      s.financial_year === fy &&
      s.invoice_type === inv.invoice_type,
  );
  if (!seq) {
    seq = {
      organization_id: orgId,
      branch_id: inv.branch_id,
      financial_year: fy,
      invoice_type: inv.invoice_type,
      prefix,
      next_number: 1,
    };
    store.invoice_sequences.push(seq);
  }

  const numStr = String(seq.next_number).padStart(5, '0');
  const invoiceNumber = `${seq.prefix}/${fy}/${numStr}`;
  seq.next_number += 1;

  if (['tax_invoice', 'bill_of_supply', 'non_gst'].includes(inv.invoice_type)) {
    const whId =
      inv.warehouse_id ||
      store.warehouses.find((w) => w.organization_id === orgId && w.is_default)?.id;

    if (whId) {
      const items = store.invoice_items.filter((it) => it.invoice_id === inv.id);
      for (const it of items) {
        if (!it.product_id) continue;
        const prod = store.products.find((p) => p.id === it.product_id);
        if (prod && prod.track_inventory) {
          recordLocalInventoryMovement(store, {
            organizationId: orgId,
            productId: it.product_id,
            warehouseId: whId,
            movementType: 'sale_out',
            quantityDelta: -it.quantity,
            referenceType: 'invoice',
            referenceId: inv.id,
            notes: `Finalized invoice ${invoiceNumber}`,
          });
        }
      }
    }
  }

  inv.invoice_number = invoiceNumber;
  inv.status = 'finalized';
  inv.balance_amount = Math.max(
    new Decimal(inv.total_amount).minus(inv.paid_amount).toNumber(),
    0,
  );
  inv.finalized_at = new Date().toISOString();

  return invoiceNumber;
}
