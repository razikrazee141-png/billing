import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

const updateBusinessSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  legalName: z.string().trim().max(150).optional().nullable(),
  gstRegistrationType: z.enum(['regular', 'composition', 'unregistered', 'sez']).optional(),
  gstin: z.string().trim().max(15).optional().nullable(),
  stateCode: z.string().trim().length(2).optional(),
  addressLine1: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  pincode: z.string().trim().max(10).optional().nullable(),
  phone: z.string().trim().max(20).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  invoicePrefix: z.string().trim().min(1).max(12).optional(),
  bankName: z.string().trim().max(100).optional().nullable(),
  bankAccountNumber: z.string().trim().max(40).optional().nullable(),
  bankIfsc: z.string().trim().max(20).optional().nullable(),
  upiId: z.string().trim().max(80).optional().nullable(),
  termsAndConditions: z.string().trim().max(1500).optional().nullable(),
});

export async function GET() {
  try {
    const ctx = await requireTenantContext();

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      return NextResponse.json({
        organization: ctx.organization,
        role: ctx.role,
        branches: store.branches.filter((b) => b.organization_id === ctx.organization.id),
        warehouses: store.warehouses.filter((w) => w.organization_id === ctx.organization.id),
      });
    }

    const { data: branches } = await ctx.supabase
      .from('branches')
      .select('id, name, code, state_code, is_default')
      .eq('organization_id', ctx.organization.id);
    const { data: warehouses } = await ctx.supabase
      .from('warehouses')
      .select('id, branch_id, name, is_default')
      .eq('organization_id', ctx.organization.id);

    return NextResponse.json({
      organization: ctx.organization,
      role: ctx.role,
      branches: branches ?? [],
      warehouses: warehouses ?? [],
    });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to load business settings', 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('business:manage');
    const body = await request.json();
    const parsed = updateBusinessSchema.safeParse(body);
    if (!parsed.success) {
      return apiError('Validation failed', 400, parsed.error.flatten());
    }

    const d = parsed.data;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const org = store.organizations.find((o) => o.id === ctx.organization.id);
      if (!org) return apiError('Organization not found', 404);
      if (d.name !== undefined) org.name = d.name;
      if (d.legalName !== undefined) org.legal_name = d.legalName;
      if (d.gstRegistrationType !== undefined) org.gst_registration_type = d.gstRegistrationType;
      if (d.gstin !== undefined) org.gstin = d.gstin || null;
      if (d.stateCode !== undefined) org.state_code = d.stateCode;
      if (d.addressLine1 !== undefined) org.address_line1 = d.addressLine1;
      if (d.city !== undefined) org.city = d.city;
      if (d.pincode !== undefined) org.pincode = d.pincode;
      if (d.phone !== undefined) org.phone = d.phone;
      if (d.email !== undefined) org.email = d.email || null;
      if (d.invoicePrefix !== undefined) org.invoice_prefix = d.invoicePrefix;
      if (d.bankName !== undefined) org.bank_name = d.bankName;
      if (d.bankAccountNumber !== undefined) org.bank_account_number = d.bankAccountNumber;
      if (d.bankIfsc !== undefined) org.bank_ifsc = d.bankIfsc;
      if (d.upiId !== undefined) org.upi_id = d.upiId;
      if (d.termsAndConditions !== undefined) org.terms_and_conditions = d.termsAndConditions;
      writeLocalStore(store);
      return NextResponse.json({ organization: org });
    }

    const { data, error } = await ctx.supabase
      .from('organizations')
      .update({
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.legalName !== undefined ? { legal_name: d.legalName } : {}),
        ...(d.gstRegistrationType !== undefined ? { gst_registration_type: d.gstRegistrationType } : {}),
        ...(d.gstin !== undefined ? { gstin: d.gstin || null } : {}),
        ...(d.stateCode !== undefined ? { state_code: d.stateCode } : {}),
        ...(d.addressLine1 !== undefined ? { address_line1: d.addressLine1 } : {}),
        ...(d.city !== undefined ? { city: d.city } : {}),
        ...(d.pincode !== undefined ? { pincode: d.pincode } : {}),
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.email !== undefined ? { email: d.email || null } : {}),
        ...(d.invoicePrefix !== undefined ? { invoice_prefix: d.invoicePrefix } : {}),
        ...(d.bankName !== undefined ? { bank_name: d.bankName } : {}),
        ...(d.bankAccountNumber !== undefined ? { bank_account_number: d.bankAccountNumber } : {}),
        ...(d.bankIfsc !== undefined ? { bank_ifsc: d.bankIfsc } : {}),
        ...(d.upiId !== undefined ? { upi_id: d.upiId } : {}),
        ...(d.termsAndConditions !== undefined ? { terms_and_conditions: d.termsAndConditions } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', ctx.organization.id)
      .select()
      .single();

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ organization: data });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to update business settings', 500);
  }
}
