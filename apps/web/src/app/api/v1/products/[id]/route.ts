import { NextRequest, NextResponse } from 'next/server';
import { productInputSchema } from '@techmithra/validation';
import { readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireTenantContext('product:manage');
    const { id } = await context.params;
    const body = await request.json();
    const parsed = productInputSchema.partial().safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    const d = parsed.data;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const prod = store.products.find(
        (p) => p.id === id && p.organization_id === ctx.organization.id,
      );
      if (!prod) return apiError('Product not found', 404);
      if (d.name !== undefined) prod.name = d.name;
      if (d.sku !== undefined) prod.sku = d.sku || null;
      if (d.barcode !== undefined) prod.barcode = d.barcode || null;
      if (d.hsnSac !== undefined) prod.hsn_sac = d.hsnSac || null;
      if (d.gstRate !== undefined) prod.gst_rate = d.gstRate;
      if (d.cessRate !== undefined) prod.cess_rate = d.cessRate;
      if (d.taxInclusive !== undefined) prod.tax_inclusive = d.taxInclusive;
      if (d.purchasePrice !== undefined) prod.purchase_price = d.purchasePrice;
      if (d.sellingPrice !== undefined) prod.selling_price = d.sellingPrice;
      if (d.mrp !== undefined) prod.mrp = d.mrp ?? null;
      if (d.minStock !== undefined) prod.min_stock = d.minStock;
      if (d.isActive !== undefined) prod.is_active = d.isActive;
      prod.updated_at = new Date().toISOString();
      writeLocalStore(store);
      return NextResponse.json({ product: prod });
    }

    const { data, error } = await ctx.supabase
      .from('products')
      .update({
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.sku !== undefined ? { sku: d.sku || null } : {}),
        ...(d.barcode !== undefined ? { barcode: d.barcode || null } : {}),
        ...(d.hsnSac !== undefined ? { hsn_sac: d.hsnSac || null } : {}),
        ...(d.gstRate !== undefined ? { gst_rate: d.gstRate } : {}),
        ...(d.cessRate !== undefined ? { cess_rate: d.cessRate } : {}),
        ...(d.taxInclusive !== undefined ? { tax_inclusive: d.taxInclusive } : {}),
        ...(d.purchasePrice !== undefined ? { purchase_price: d.purchasePrice } : {}),
        ...(d.sellingPrice !== undefined ? { selling_price: d.sellingPrice } : {}),
        ...(d.mrp !== undefined ? { mrp: d.mrp } : {}),
        ...(d.minStock !== undefined ? { min_stock: d.minStock } : {}),
        ...(d.isActive !== undefined ? { is_active: d.isActive } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('organization_id', ctx.organization.id)
      .select()
      .single();

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ product: data });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to update product', 500);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireTenantContext('product:manage');
    const { id } = await context.params;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const referenced = store.invoice_items.some(
        (it) => it.organization_id === ctx.organization.id && it.product_id === id,
      );
      if (referenced) {
        const prod = store.products.find((p) => p.id === id && p.organization_id === ctx.organization.id);
        if (prod) prod.is_active = false;
        writeLocalStore(store);
        return NextResponse.json({ deactivated: true });
      }
      store.products = store.products.filter(
        (p) => !(p.id === id && p.organization_id === ctx.organization.id),
      );
      writeLocalStore(store);
      return NextResponse.json({ deleted: true });
    }

    const { count } = await ctx.supabase
      .from('invoice_items')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', ctx.organization.id)
      .eq('product_id', id);

    if ((count ?? 0) > 0) {
      const { error } = await ctx.supabase
        .from('products')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('organization_id', ctx.organization.id);
      if (error) return apiError(error.message, 400);
      return NextResponse.json({ deactivated: true });
    }

    const { error } = await ctx.supabase
      .from('products')
      .delete()
      .eq('id', id)
      .eq('organization_id', ctx.organization.id);
    if (error) return apiError(error.message, 400);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to delete product', 500);
  }
}
