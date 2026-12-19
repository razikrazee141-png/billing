import { NextRequest, NextResponse } from 'next/server';
import { supplierInputSchema } from '@techmithra/validation';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantContext();
    const search = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() ?? '';

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const suppliers = store.suppliers
        .filter((s) => s.organization_id === ctx.organization.id)
        .filter((s) =>
          !search
            ? true
            : [s.name, s.phone, s.gstin].some((v) => v?.toLowerCase().includes(search)),
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      return NextResponse.json({ suppliers });
    }

    let query = ctx.supabase
      .from('suppliers')
      .select('*')
      .eq('organization_id', ctx.organization.id)
      .order('name', { ascending: true })
      .limit(200);

    if (search) {
      query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%,gstin.ilike.%${search}%`);
    }

    const { data, error } = await query;
    if (error) return apiError(error.message, 400);
    return NextResponse.json({ suppliers: data ?? [] });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to fetch suppliers', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('supplier:manage');
    const body = await request.json();
    const parsed = supplierInputSchema.safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    const d = parsed.data;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const supplier = {
        id: newUuid(),
        organization_id: ctx.organization.id,
        name: d.name,
        phone: d.phone || null,
        email: d.email || null,
        gstin: d.gstin || null,
        state_code: d.stateCode,
        address: d.address || null,
        opening_balance: d.openingBalance,
        created_at: new Date().toISOString(),
      };
      store.suppliers.push(supplier);
      writeLocalStore(store);
      return NextResponse.json({ supplier }, { status: 201 });
    }

    const { data, error } = await ctx.supabase
      .from('suppliers')
      .insert({
        organization_id: ctx.organization.id,
        name: d.name,
        phone: d.phone || null,
        email: d.email || null,
        gstin: d.gstin || null,
        state_code: d.stateCode,
        address: d.address || null,
        opening_balance: d.openingBalance,
      })
      .select()
      .single();

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ supplier: data }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to create supplier', 500);
  }
}
