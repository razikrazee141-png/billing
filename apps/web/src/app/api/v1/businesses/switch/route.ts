import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireAuthenticatedUser, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

const switchSchema = z.object({
  organizationId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedUser();
    const body = await request.json();
    const parsed = switchSchema.safeParse(body);
    if (!parsed.success) return apiError('Invalid organization ID', 400);

    if (auth.mode === 'local' || !auth.supabase) {
      const store = readLocalStore();
      const member = store.organization_users.find(
        (m) =>
          m.user_id === auth.user.id &&
          m.organization_id === parsed.data.organizationId &&
          m.is_active,
      );
      if (!member) {
        return apiError('Forbidden: you are not a member of that organization', 403);
      }
      const user = store.users.find((u) => u.id === auth.user.id);
      if (user) {
        user.activeOrganizationId = parsed.data.organizationId;
        writeLocalStore(store);
      }
      return NextResponse.json({ activeOrganizationId: parsed.data.organizationId });
    }

    const { data: membership } = await auth.supabase
      .from('organization_users')
      .select('organization_id')
      .eq('user_id', auth.user.id)
      .eq('organization_id', parsed.data.organizationId)
      .eq('is_active', true)
      .maybeSingle();

    if (!membership) {
      return apiError('Forbidden: you are not a member of that organization', 403);
    }

    const { error } = await auth.supabase
      .from('profiles')
      .update({
        active_organization_id: parsed.data.organizationId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', auth.user.id);

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ activeOrganizationId: parsed.data.organizationId });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to switch organization', 500);
  }
}
