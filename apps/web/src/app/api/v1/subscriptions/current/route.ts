import { NextResponse } from 'next/server';
import { DEFAULT_PLANS, readLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET() {
  try {
    const ctx = await requireTenantContext();

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const sub = store.subscriptions.find((s) => s.organization_id === ctx.organization.id);
      const plan = DEFAULT_PLANS.find((p) => p.id === (sub?.plan_id ?? 'free')) ?? DEFAULT_PLANS[0];
      return NextResponse.json({
        subscription: sub ? { ...sub, plans: plan } : { plan_id: 'free', status: 'active', plans: plan },
        plans: DEFAULT_PLANS,
        payments: [],
      });
    }

    const [{ data: subscription }, { data: plans }, { data: payments }] = await Promise.all([
      ctx.supabase
        .from('subscriptions')
        .select('*, plans(*)')
        .eq('organization_id', ctx.organization.id)
        .maybeSingle(),
      ctx.supabase.from('plans').select('*').eq('is_active', true).order('annual_price_inr'),
      ctx.supabase
        .from('subscription_payments')
        .select('*')
        .eq('organization_id', ctx.organization.id)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    return NextResponse.json({
      subscription,
      plans: plans ?? [],
      payments: payments ?? [],
    });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to load subscription', 500);
  }
}
