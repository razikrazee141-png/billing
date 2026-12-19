import { NextRequest, NextResponse } from 'next/server';
import { inventoryAdjustmentSchema } from '@techmithra/validation';
import { recordLocalInventoryMovement } from '@/lib/local/operations';
import { readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET() {
  try {
    const ctx = await requireTenantContext();

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const orgId = ctx.organization.id;
      const balances = store.stock_balances
        .filter((b) => b.organization_id === orgId)
        .map((b) => {
          const p = store.products.find((x) => x.id === b.product_id);
          const w = store.warehouses.find((x) => x.id === b.warehouse_id);
          return {
            ...b,
            products: p ? { id: p.id, name: p.name, sku: p.sku, min_stock: p.min_stock } : null,
            warehouses: w ? { id: w.id, name: w.name } : null,
          };
        });
      const movements = store.inventory_movements
        .filter((m) => m.organization_id === orgId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 100)
        .map((m) => {
          const p = store.products.find((x) => x.id === m.product_id);
          const w = store.warehouses.find((x) => x.id === m.warehouse_id);
          return {
            ...m,
            products: p ? { name: p.name, sku: p.sku } : null,
            warehouses: w ? { name: w.name } : null,
          };
        });
      const warehouses = store.warehouses.filter((w) => w.organization_id === orgId);
      return NextResponse.json({ balances, movements, warehouses });
    }

    const [{ data: balances }, { data: movements }, { data: warehouses }] = await Promise.all([
      ctx.supabase
        .from('stock_balances')
        .select('id, quantity, updated_at, products(id, name, sku, min_stock), warehouses(id, name)')
        .eq('organization_id', ctx.organization.id),
      ctx.supabase
        .from('inventory_movements')
        .select('id, movement_type, quantity_delta, notes, created_at, products(name, sku), warehouses(name)')
        .eq('organization_id', ctx.organization.id)
        .order('created_at', { ascending: false })
        .limit(100),
      ctx.supabase
        .from('warehouses')
        .select('id, name, is_default')
        .eq('organization_id', ctx.organization.id),
    ]);

    return NextResponse.json({
      balances: balances ?? [],
      movements: movements ?? [],
      warehouses: warehouses ?? [],
    });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to load inventory', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('inventory:manage');
    const body = await request.json();
    const parsed = inventoryAdjustmentSchema.safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    const d = parsed.data;
    const movementType = d.direction === 'in' ? 'adjustment_in' : 'adjustment_out';
    const delta = d.direction === 'in' ? d.quantity : -d.quantity;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const movementId = recordLocalInventoryMovement(store, {
        organizationId: ctx.organization.id,
        productId: d.productId,
        warehouseId: d.warehouseId,
        movementType,
        quantityDelta: delta,
        notes: d.notes,
      });
      writeLocalStore(store);
      return NextResponse.json({ movementId }, { status: 201 });
    }

    const { data: movementId, error } = await ctx.supabase.rpc('record_inventory_movement', {
      p_org_id: ctx.organization.id,
      p_product_id: d.productId,
      p_warehouse_id: d.warehouseId,
      p_movement_type: movementType,
      p_quantity_delta: delta,
      p_notes: d.notes,
    });

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ movementId }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to record inventory adjustment', 500);
  }
}
