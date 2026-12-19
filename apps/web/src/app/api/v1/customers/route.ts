import { NextRequest, NextResponse } from 'next/server';
import { customerInputSchema } from '@techmithra/validation';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantContext();
    const search = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() ?? '';

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const customers = store.customers
        .filter((c) => c.organization_id === ctx.organization.id)
        .filter((c) =>
          !search
            ? true
            : [c.name, c.phone, c.gstin].some((v) => v?.toLowerCase().includes(search)),
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      return NextResponse.json({ customers });
    }

    let query = ctx.supabase
      .from('customers')
      .select('*')
      .eq('organization_id', ctx.organization.id)
      .order('name', { ascending: true })
      .limit(200);

    if (search) {
      query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%,gstin.ilike.%${search}%`);
    }

    const { data, error } = await query;
    if (error) return apiError(error.message, 400);
    return NextResponse.json({ customers: data ?? [] });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to fetch customers', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('customer:manage');
    const body = await request.json();
    const parsed = customerInputSchema.safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    const d = parsed.data;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const customer = {
        id: newUuid(),
        organization_id: ctx.organization.id,
        name: d.name,
        phone: d.phone || null,
        email: d.email || null,
        gstin: d.gstin || null,
        state_code: d.stateCode,
        billing_address: d.billingAddress || null,
        shipping_address: d.shippingAddress || null,
        credit_limit: d.creditLimit,
        opening_balance: d.openingBalance,
        created_at: new Date().toISOString(),
      };
      store.customers.push(customer);
      writeLocalStore(store);
      return NextResponse.json({ customer }, { status: 201 });
    }

    const { data, error } = await ctx.supabase
      .from('customers')
      .insert({
        organization_id: ctx.organization.id,
        name: d.name,
        phone: d.phone || null,
        email: d.email || null,
        gstin: d.gstin || null,
        state_code: d.stateCode,
        billing_address: d.billingAddress || null,
        shipping_address: d.shippingAddress || null,
        credit_limit: d.creditLimit,
        opening_balance: d.openingBalance,
      })
      .select()
      .single();

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ customer: data }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to create customer', 500);
  }
}
