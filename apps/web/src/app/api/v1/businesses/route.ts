import { NextRequest, NextResponse } from 'next/server';
import { createOrganizationSchema } from '@techmithra/validation';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import {
  requireAuthenticatedUser,
  requireTenantContext,
  TenantAuthError,
} from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET() {
  try {
    const ctx = await requireTenantContext();
    return NextResponse.json({
      currentOrganization: ctx.organization,
      role: ctx.role,
      organizations: ctx.organizations,
    });
  } catch (err) {
    if (err instanceof TenantAuthError) {
      return apiError(err.message, err.status);
    }
    return apiError('Failed to fetch businesses', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedUser();
    const body = await request.json();
    const parsed = createOrganizationSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, parsed.error.flatten());
    }

    const v = parsed.data;

    if (auth.mode === 'local' || !auth.supabase) {
      const store = readLocalStore();
      const orgId = newUuid();
      const branchId = newUuid();
      const warehouseId = newUuid();

      store.organizations.push({
        id: orgId,
        name: v.name,
        legal_name: v.legalName ?? null,
        business_category: v.businessCategory,
        gst_registration_type: v.gstRegistrationType,
        gstin: v.gstin || null,
        state_code: v.stateCode,
        address_line1: v.addressLine1 ?? null,
        city: v.city ?? null,
        pincode: v.pincode ?? null,
        phone: v.phone ?? null,
        email: v.email || null,
        logo_url: null,
        invoice_prefix: v.invoicePrefix || 'TM',
        financial_year_start_month: v.financialYearStartMonth || 4,
        bank_name: null,
        bank_account_number: null,
        bank_ifsc: null,
        upi_id: null,
        terms_and_conditions: null,
        created_at: new Date().toISOString(),
      });

      store.organization_users.push({
        id: newUuid(),
        organization_id: orgId,
        user_id: auth.user.id,
        role: 'owner',
        is_active: true,
      });

      store.branches.push({
        id: branchId,
        organization_id: orgId,
        name: v.defaultBranchName || 'Main Branch',
        code: 'MAIN',
        state_code: v.stateCode,
        is_default: true,
      });

      store.warehouses.push({
        id: warehouseId,
        organization_id: orgId,
        branch_id: branchId,
        name: v.defaultWarehouseName || 'Main Warehouse',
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

      const user = store.users.find((u) => u.id === auth.user.id);
      if (user) {
        user.activeOrganizationId = orgId;
      }

      writeLocalStore(store);
      return NextResponse.json({ organizationId: orgId }, { status: 201 });
    }

    const { data: orgId, error } = await auth.supabase.rpc('create_organization_with_owner', {
      p_name: v.name,
      p_legal_name: v.legalName ?? null,
      p_business_category: v.businessCategory,
      p_gst_registration_type: v.gstRegistrationType,
      p_gstin: v.gstin ?? null,
      p_state_code: v.stateCode,
      p_address_line1: v.addressLine1 ?? null,
      p_city: v.city ?? null,
      p_pincode: v.pincode ?? null,
      p_phone: v.phone ?? null,
      p_email: v.email ?? null,
      p_invoice_prefix: v.invoicePrefix,
      p_fy_start_month: v.financialYearStartMonth,
      p_branch_name: v.defaultBranchName,
      p_warehouse_name: v.defaultWarehouseName,
    });

    if (error) {
      return apiError(error.message, 400);
    }

    return NextResponse.json({ organizationId: orgId }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) {
      return apiError(err.message, err.status);
    }
    return apiError('Failed to create business organization', 500);
  }
}
