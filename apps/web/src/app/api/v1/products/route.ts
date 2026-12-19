import { NextRequest, NextResponse } from 'next/server';
import { productInputSchema } from '@techmithra/validation';
import { recordLocalInventoryMovement } from '@/lib/local/operations';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantContext();
    const search = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() ?? '';

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const rows = store.products
        .filter((p) => p.organization_id === ctx.organization.id)
        .filter((p) =>
          !search
            ? true
            : [p.name, p.sku, p.barcode, p.hsn_sac].some((v) =>
                v?.toLowerCase().includes(search),
              ),
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((p) => ({
          ...p,
          stock_balances: store.stock_balances.filter((b) => b.product_id === p.id),
        }));
      return NextResponse.json({ products: rows });
    }

    let query = ctx.supabase
      .from('products')
      .select('*, stock_balances(quantity, warehouse_id)')
      .eq('organization_id', ctx.organization.id)
      .order('created_at', { ascending: false })
      .limit(200);

    if (search) {
      query = query.or(`name.ilike.%${search}%,sku.ilike.%${search}%,barcode.ilike.%${search}%,hsn_sac.ilike.%${search}%`);
    }

    const { data, error } = await query;
    if (error) return apiError(error.message, 400);
    return NextResponse.json({ products: data ?? [] });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to load products', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('product:manage');
    const body = await request.json();
    const parsed = productInputSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Validation failed', 400, parsed.error.flatten());
    }

    const d = parsed.data;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const now = new Date().toISOString();
      const product = {
        id: newUuid(),
        organization_id: ctx.organization.id,
        name: d.name,
        sku: d.sku || null,
        barcode: d.barcode || null,
        description: d.description || null,
        brand: d.brand || null,
        hsn_sac: d.hsnSac || null,
        gst_rate: d.gstRate,
        cess_rate: d.cessRate,
        tax_inclusive: d.taxInclusive,
        purchase_price: d.purchasePrice,
        selling_price: d.sellingPrice,
        mrp: d.mrp ?? null,
        min_stock: d.minStock,
        track_inventory: d.trackInventory,
        is_active: d.isActive,
        created_at: now,
        updated_at: now,
      };
      store.products.push(product);

      if (d.trackInventory && d.openingStock > 0 && ctx.defaultWarehouseId) {
        recordLocalInventoryMovement(store, {
          organizationId: ctx.organization.id,
          productId: product.id,
          warehouseId: ctx.defaultWarehouseId,
          movementType: 'opening_stock',
          quantityDelta: d.openingStock,
          unitCost: d.purchasePrice,
          referenceType: 'product',
          referenceId: product.id,
          notes: 'Opening stock on product creation',
        });
      }

      writeLocalStore(store);
      return NextResponse.json({ product }, { status: 201 });
    }

    const { data: product, error } = await ctx.supabase
      .from('products')
      .insert({
        organization_id: ctx.organization.id,
        category_id: d.categoryId ?? null,
        unit_id: d.unitId ?? null,
        name: d.name,
        sku: d.sku || null,
        barcode: d.barcode || null,
        description: d.description || null,
        brand: d.brand || null,
        hsn_sac: d.hsnSac || null,
        gst_rate: d.gstRate,
        cess_rate: d.cessRate,
        tax_inclusive: d.taxInclusive,
        purchase_price: d.purchasePrice,
        selling_price: d.sellingPrice,
        mrp: d.mrp ?? null,
        min_stock: d.minStock,
        track_inventory: d.trackInventory,
        is_active: d.isActive,
      })
      .select()
      .single();

    if (error) return apiError(error.message, 400);

    if (d.trackInventory && d.openingStock > 0 && ctx.defaultWarehouseId) {
      const { error: invErr } = await ctx.supabase.rpc('record_inventory_movement', {
        p_org_id: ctx.organization.id,
        p_product_id: product.id,
        p_warehouse_id: ctx.defaultWarehouseId,
        p_movement_type: 'opening_stock',
        p_quantity_delta: d.openingStock,
        p_unit_cost: d.purchasePrice,
        p_reference_type: 'product',
        p_reference_id: product.id,
        p_notes: 'Opening stock on product creation',
      });
      if (invErr) {
        return apiError(`Product created, but opening stock failed: ${invErr.message}`, 400);
      }
    }

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to create product', 500);
  }
}
