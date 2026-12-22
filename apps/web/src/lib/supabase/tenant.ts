import { hasPermission } from '@techmithra/billing-core';
import type { OrganizationRole, PermissionKey } from '@techmithra/shared-types';
import { getLocalSessionFromCookies, hashPassword } from '@/lib/local/session';
import { newUuid, readLocalStore, writeLocalStore, type LocalStoreData } from '@/lib/local/store';
import { createSupabaseServerClient } from './server';
import { getSupabaseEnv } from './env';

export interface TenantOrganization {
  id: string;
  name: string;
  legal_name: string | null;
  business_category: string;
  gst_registration_type: string;
  gstin: string | null;
  state_code: string;
  address_line1: string | null;
  city: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  logo_url: string | null;
  invoice_prefix: string;
  financial_year_start_month: number;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  upi_id: string | null;
  terms_and_conditions: string | null;
}

export interface TenantContext {
  mode: 'supabase' | 'local';
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> | null;
  user: { id: string; email: string };
  organization: TenantOrganization;
  role: OrganizationRole;
  defaultBranchId: string | null;
  defaultWarehouseId: string | null;
  organizations: Array<{ id: string; name: string; role: OrganizationRole }>;
}

export class TenantAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

function ensureLocalGuestWorkspace(store: LocalStoreData): { id: string; email: string } {
  let user = store.users[0];
  let dirty = false;

  if (!user) {
    user = {
      id: newUuid(),
      email: 'owner@techmithra.in',
      fullName: 'Business Owner',
      passwordHash: hashPassword('Techmithra@Local'),
      emailVerified: true,
      verificationTokenHash: null,
      activeOrganizationId: null,
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    dirty = true;
  }

  let memberships = store.organization_users.filter(
    (m) => m.user_id === user.id && m.is_active,
  );

  if (memberships.length === 0) {
    const orgId = newUuid();
    const branchId = newUuid();
    const warehouseId = newUuid();

    store.organizations.push({
      id: orgId,
      name: 'Techmithra Enterprises',
      legal_name: 'Techmithra Enterprises Pvt. Ltd.',
      business_category: 'retail',
      gst_registration_type: 'regular',
      gstin: '29AABCT1234F1Z5',
      state_code: '29',
      address_line1: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      pincode: '560038',
      phone: '+91 98765 43210',
      email: 'billing@techmithra.in',
      logo_url: null,
      invoice_prefix: 'TM',
      financial_year_start_month: 4,
      bank_name: 'HDFC Bank',
      bank_account_number: '50200012345678',
      bank_ifsc: 'HDFC0000123',
      upi_id: 'techmithra@hdfcbank',
      terms_and_conditions:
        '1. Goods once sold will not be taken back.\n2. Subject to Bengaluru jurisdiction.',
      created_at: new Date().toISOString(),
    });

    store.organization_users.push({
      id: newUuid(),
      organization_id: orgId,
      user_id: user.id,
      role: 'owner',
      is_active: true,
    });

    store.branches.push({
      id: branchId,
      organization_id: orgId,
      name: 'Main Branch',
      code: 'MAIN',
      state_code: '29',
      is_default: true,
    });

    store.warehouses.push({
      id: warehouseId,
      organization_id: orgId,
      branch_id: branchId,
      name: 'Main Warehouse',
      is_default: true,
    });

    for (const cat of [
      'Rent & Utilities',
      'Staff Salaries',
      'Transport & Logistics',
      'Office Supplies',
      'Marketing',
    ]) {
      store.expense_categories.push({ id: newUuid(), organization_id: orgId, name: cat });
    }

    store.subscriptions.push({
      id: newUuid(),
      organization_id: orgId,
      plan_id: 'free',
      status: 'active',
    });

    user.activeOrganizationId = orgId;
    memberships = store.organization_users.filter(
      (m) => m.user_id === user.id && m.is_active,
    );
    dirty = true;
  }

  if (dirty) {
    writeLocalStore(store);
  }

  return { id: user.id, email: user.email };
}

export async function requireAuthenticatedUser(): Promise<{
  mode: 'supabase' | 'local';
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> | null;
  user: { id: string; email: string };
}> {
  const { isConfigured } = getSupabaseEnv();

  if (!isConfigured) {
    const store = readLocalStore();
    const session = await getLocalSessionFromCookies();
    if (session) {
      const existing = store.users.find((u) => u.id === session.userId);
      if (existing) {
        return {
          mode: 'local',
          supabase: null,
          user: { id: existing.id, email: existing.email },
        };
      }
    }
    // Skip login requirement in standalone mode: auto-resolve default business owner
    const guest = ensureLocalGuestWorkspace(store);
    return {
      mode: 'local',
      supabase: null,
      user: guest,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new TenantAuthError('Authentication required.', 401);
  }

  return {
    mode: 'supabase',
    supabase,
    user: { id: user.id, email: user.email ?? '' },
  };
}

export async function requireTenantContext(
  requiredPermission?: PermissionKey,
  requestedOrgId?: string | null,
): Promise<TenantContext> {
  const auth = await requireAuthenticatedUser();

  if (auth.mode === 'local' || !auth.supabase) {
    const store = readLocalStore();
    ensureLocalGuestWorkspace(store);

    const user = store.users.find((u) => u.id === auth.user.id) ?? store.users[0]!;
    const memberships = store.organization_users.filter(
      (m) => m.user_id === user.id && m.is_active,
    );

    const targetOrgId = requestedOrgId || user.activeOrganizationId;
    const activeMembership =
      memberships.find((m) => m.organization_id === targetOrgId) ?? memberships[0]!;

    const org = store.organizations.find((o) => o.id === activeMembership.organization_id);
    if (!org) {
      throw new TenantAuthError('Organization record unavailable.', 404);
    }

    if (requiredPermission && !hasPermission(activeMembership.role, requiredPermission)) {
      throw new TenantAuthError(
        `Forbidden: role '${activeMembership.role}' lacks '${requiredPermission}' permission.`,
        403,
      );
    }

    const branch =
      store.branches.find((b) => b.organization_id === org.id && b.is_default) ??
      store.branches.find((b) => b.organization_id === org.id);
    const warehouse =
      store.warehouses.find((w) => w.organization_id === org.id && w.is_default) ??
      store.warehouses.find((w) => w.organization_id === org.id);

    const organizations = memberships
      .map((m) => {
        const o = store.organizations.find((x) => x.id === m.organization_id);
        return o ? { id: o.id, name: o.name, role: m.role } : null;
      })
      .filter((x): x is { id: string; name: string; role: OrganizationRole } => Boolean(x));

    return {
      mode: 'local',
      supabase: null,
      user: { id: user.id, email: user.email },
      organization: org,
      role: activeMembership.role,
      defaultBranchId: branch?.id ?? null,
      defaultWarehouseId: warehouse?.id ?? null,
      organizations,
    };
  }

  const supabase = auth.supabase;
  const { data: memberships, error: memberError } = await supabase
    .from('organization_users')
    .select(
      'organization_id, role, is_active, organizations!inner(id, name, legal_name, business_category, gst_registration_type, gstin, state_code, address_line1, city, pincode, phone, email, logo_url, invoice_prefix, financial_year_start_month, bank_name, bank_account_number, bank_ifsc, upi_id, terms_and_conditions)',
    )
    .eq('user_id', auth.user.id)
    .eq('is_active', true);

  if (memberError) {
    throw new TenantAuthError(`Failed to resolve organization membership: ${memberError.message}`, 500);
  }

  if (!memberships || memberships.length === 0) {
    throw new TenantAuthError('No active business organization found. Complete onboarding first.', 404);
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('active_organization_id')
    .eq('id', auth.user.id)
    .maybeSingle();

  const targetOrgId = requestedOrgId || profile?.active_organization_id;
  const activeMembership =
    memberships.find((m) => m.organization_id === targetOrgId) ?? memberships[0]!;

  const orgRaw = Array.isArray(activeMembership.organizations)
    ? activeMembership.organizations[0]
    : activeMembership.organizations;

  if (!orgRaw) {
    throw new TenantAuthError('Organization record unavailable.', 404);
  }

  const role = activeMembership.role as OrganizationRole;
  if (requiredPermission && !hasPermission(role, requiredPermission)) {
    throw new TenantAuthError(`Forbidden: role '${role}' lacks '${requiredPermission}' permission.`, 403);
  }

  const [{ data: branches }, { data: warehouses }] = await Promise.all([
    supabase
      .from('branches')
      .select('id, is_default')
      .eq('organization_id', orgRaw.id)
      .order('is_default', { ascending: false })
      .limit(1),
    supabase
      .from('warehouses')
      .select('id, is_default')
      .eq('organization_id', orgRaw.id)
      .order('is_default', { ascending: false })
      .limit(1),
  ]);

  const organizations = memberships.map((m) => {
    const o = Array.isArray(m.organizations) ? m.organizations[0] : m.organizations;
    return {
      id: m.organization_id as string,
      name: (o?.name as string) ?? 'Business',
      role: m.role as OrganizationRole,
    };
  });

  return {
    mode: 'supabase',
    supabase,
    user: auth.user,
    organization: orgRaw as TenantOrganization,
    role,
    defaultBranchId: branches?.[0]?.id ?? null,
    defaultWarehouseId: warehouses?.[0]?.id ?? null,
    organizations,
  };
}
