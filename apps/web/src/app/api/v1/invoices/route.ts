import { NextRequest, NextResponse } from 'next/server';
import { calculateGstInvoice } from '@techmithra/gst-engine';
import { createInvoiceSchema } from '@techmithra/validation';
import { finalizeLocalInvoice } from '@/lib/local/operations';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantContext();
    const status = request.nextUrl.searchParams.get('status')?.trim();
    const q = request.nextUrl.searchParams.get('q')?.trim().toLowerCase();

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const rows = store.invoices
        .filter((inv) => inv.organization_id === ctx.organization.id)
        .filter((inv) => (!status || status === 'all' ? true : inv.status === status))
        .filter((inv) =>
          !q ? true : (inv.invoice_number ?? '').toLowerCase().includes(q),
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((inv) => {
          const cust = inv.customer_id
            ? store.customers.find((c) => c.id === inv.customer_id) ?? null
            : null;
          return {
            ...inv,
            customers: cust
              ? { id: cust.id, name: cust.name, phone: cust.phone, gstin: cust.gstin }
              : null,
          };
        });
      return NextResponse.json({ invoices: rows });
    }

    let query = ctx.supabase
      .from('invoices')
      .select('*, customers(id, name, phone, gstin)')
      .eq('organization_id', ctx.organization.id)
      .order('created_at', { ascending: false })
      .limit(150);

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }
    if (q) {
      query = query.or(`invoice_number.ilike.%${q}%`);
    }

    const { data, error } = await query;
    if (error) return apiError(error.message, 400);
    return NextResponse.json({ invoices: data ?? [] });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to fetch invoices', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('invoice:create');
    const body = await request.json();
    const parsed = createInvoiceSchema.safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    const d = parsed.data;
    const branchId = d.branchId || ctx.defaultBranchId;
    if (!branchId) {
      return apiError('No default branch configured for organization.', 400);
    }

    const calc = calculateGstInvoice({
      invoiceType: d.invoiceType,
      supplierStateCode: ctx.organization.state_code,
      placeOfSupplyStateCode: d.placeOfSupplyStateCode,
      defaultTaxMode: d.taxMode,
      invoiceDiscountType: d.invoiceDiscountType,
      invoiceDiscountValue: d.invoiceDiscountValue,
      roundingMode: d.roundingMode,
      isSezSupply: ctx.organization.gst_registration_type === 'sez',
      items: d.items,
    });

    const businessSnapshot = {
      name: ctx.organization.name,
      legal_name: ctx.organization.legal_name,
      gstin: ctx.organization.gstin,
      state_code: ctx.organization.state_code,
      address_line1: ctx.organization.address_line1,
      city: ctx.organization.city,
      pincode: ctx.organization.pincode,
      phone: ctx.organization.phone,
      email: ctx.organization.email,
      bank_name: ctx.organization.bank_name,
      bank_account_number: ctx.organization.bank_account_number,
      bank_ifsc: ctx.organization.bank_ifsc,
      upi_id: ctx.organization.upi_id,
    };

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      let customerSnapshot: Record<string, unknown> = {};
      if (d.customerId) {
        const customer = store.customers.find(
          (c) => c.id === d.customerId && c.organization_id === ctx.organization.id,
        );
        if (!customer) {
          return apiError('Selected customer does not belong to this organization.', 404);
        }
        customerSnapshot = {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          gstin: customer.gstin,
          state_code: customer.state_code,
          billing_address: customer.billing_address,
        };
      }

      const invoiceId = newUuid();
      const invoice = {
        id: invoiceId,
        organization_id: ctx.organization.id,
        branch_id: branchId,
        warehouse_id: d.warehouseId || ctx.defaultWarehouseId,
        customer_id: d.customerId || null,
        invoice_number: null as string | null,
        invoice_type: d.invoiceType,
        status: 'draft',
        invoice_date: d.invoiceDate,
        due_date: d.dueDate || null,
        supplier_state_code: ctx.organization.state_code,
        place_of_supply_state_code: d.placeOfSupplyStateCode,
        is_inter_state: calc.isInterState,
        tax_mode: d.taxMode,
        invoice_discount_type: d.invoiceDiscountType,
        invoice_discount_value: d.invoiceDiscountValue,
        rounding_mode: d.roundingMode,
        subtotal: Number(calc.subtotalBeforeDiscounts),
        discount_amount: Number(calc.totalDiscountAmount),
        taxable_amount: Number(calc.taxableAmount),
        cgst_amount: Number(calc.cgstAmount),
        sgst_amount: Number(calc.sgstAmount),
        igst_amount: Number(calc.igstAmount),
        cess_amount: Number(calc.cessAmount),
        round_off: Number(calc.roundOff),
        total_amount: Number(calc.grandTotal),
        paid_amount: 0,
        balance_amount: Number(calc.grandTotal),
        customer_snapshot: customerSnapshot,
        business_snapshot: businessSnapshot,
        notes: d.notes || null,
        terms_and_conditions: d.termsAndConditions || ctx.organization.terms_and_conditions || null,
        gst_engine_version: calc.engineVersion,
        finalized_at: null,
        cancelled_at: null,
        cancellation_reason: null,
        created_at: new Date().toISOString(),
      };

      store.invoices.push(invoice);

      calc.lines.forEach((line, idx) => {
        store.invoice_items.push({
          id: newUuid(),
          organization_id: ctx.organization.id,
          invoice_id: invoiceId,
          product_id: line.productId ?? null,
          line_index: idx,
          description: line.description,
          hsn_sac: line.hsnSac,
          quantity: Number(line.quantity),
          unit_price: Number(line.unitPrice),
          discount_type: d.items[idx]?.discountType ?? 'flat',
          discount_value: d.items[idx]?.discountValue ?? 0,
          tax_mode: line.taxMode,
          gross_amount: Number(line.grossAmount),
          line_discount_amount: Number(line.lineDiscountAmount),
          invoice_discount_share: Number(line.invoiceDiscountShare),
          taxable_value: Number(line.taxableValue),
          gst_rate: Number(line.gstRate),
          cess_rate: Number(line.cessRate),
          cgst_amount: Number(line.cgstAmount),
          sgst_amount: Number(line.sgstAmount),
          igst_amount: Number(line.igstAmount),
          cess_amount: Number(line.cessAmount),
          total_tax_amount: Number(line.totalTaxAmount),
          line_total: Number(line.lineTotal),
        });
      });

      if (body?.finalizeImmediately === true) {
        finalizeLocalInvoice(store, invoiceId, ctx.organization.id);
      }

      writeLocalStore(store);
      return NextResponse.json({ invoice, calculation: calc }, { status: 201 });
    }

    let customerSnapshot: Record<string, unknown> = {};
    if (d.customerId) {
      const { data: customer } = await ctx.supabase
        .from('customers')
        .select('id, name, phone, email, gstin, state_code, billing_address')
        .eq('id', d.customerId)
        .eq('organization_id', ctx.organization.id)
        .maybeSingle();

      if (!customer) {
        return apiError('Selected customer does not belong to this organization.', 404);
      }
      customerSnapshot = customer;
    }

    const { data: invoice, error: invError } = await ctx.supabase
      .from('invoices')
      .insert({
        organization_id: ctx.organization.id,
        branch_id: branchId,
        warehouse_id: d.warehouseId || ctx.defaultWarehouseId,
        customer_id: d.customerId || null,
        invoice_type: d.invoiceType,
        status: 'draft',
        invoice_date: d.invoiceDate,
        due_date: d.dueDate || null,
        supplier_state_code: ctx.organization.state_code,
        place_of_supply_state_code: d.placeOfSupplyStateCode,
        is_inter_state: calc.isInterState,
        tax_mode: d.taxMode,
        invoice_discount_type: d.invoiceDiscountType,
        invoice_discount_value: d.invoiceDiscountValue,
        rounding_mode: d.roundingMode,
        subtotal: calc.subtotalBeforeDiscounts,
        discount_amount: calc.totalDiscountAmount,
        taxable_amount: calc.taxableAmount,
        cgst_amount: calc.cgstAmount,
        sgst_amount: calc.sgstAmount,
        igst_amount: calc.igstAmount,
        cess_amount: calc.cessAmount,
        round_off: calc.roundOff,
        total_amount: calc.grandTotal,
        paid_amount: 0,
        balance_amount: calc.grandTotal,
        customer_snapshot: customerSnapshot,
        business_snapshot: businessSnapshot,
        notes: d.notes || null,
        terms_and_conditions: d.termsAndConditions || ctx.organization.terms_and_conditions || null,
        gst_engine_version: calc.engineVersion,
        created_by: ctx.user.id,
      })
      .select()
      .single();

    if (invError || !invoice) {
      return apiError(invError?.message ?? 'Failed to create invoice', 400);
    }

    const itemsPayload = calc.lines.map((line, idx) => ({
      organization_id: ctx.organization.id,
      invoice_id: invoice.id,
      product_id: line.productId ?? null,
      line_index: idx,
      description: line.description,
      hsn_sac: line.hsnSac,
      quantity: line.quantity,
      unit_price: line.unitPrice,
      discount_type: d.items[idx]?.discountType ?? 'flat',
      discount_value: d.items[idx]?.discountValue ?? 0,
      tax_mode: line.taxMode,
      gross_amount: line.grossAmount,
      line_discount_amount: line.lineDiscountAmount,
      invoice_discount_share: line.invoiceDiscountShare,
      taxable_value: line.taxableValue,
      gst_rate: line.gstRate,
      cess_rate: line.cessRate,
      cgst_amount: line.cgstAmount,
      sgst_amount: line.sgstAmount,
      igst_amount: line.igstAmount,
      cess_amount: line.cessAmount,
      total_tax_amount: line.totalTaxAmount,
      line_total: line.lineTotal,
    }));

    const { data: insertedItems, error: itemsError } = await ctx.supabase
      .from('invoice_items')
      .insert(itemsPayload)
      .select('id, line_index');

    if (itemsError) {
      await ctx.supabase.from('invoices').delete().eq('id', invoice.id);
      return apiError(itemsError.message, 400);
    }

    const taxLines: Array<Record<string, unknown>> = [];
    for (const inserted of insertedItems ?? []) {
      const line = calc.lines[inserted.line_index];
      if (!line) continue;
      if (Number(line.cgstAmount) > 0) {
        taxLines.push({
          organization_id: ctx.organization.id,
          invoice_id: invoice.id,
          invoice_item_id: inserted.id,
          tax_type: 'CGST',
          rate: line.cgstRate,
          amount: line.cgstAmount,
        });
      }
      if (Number(line.sgstAmount) > 0) {
        taxLines.push({
          organization_id: ctx.organization.id,
          invoice_id: invoice.id,
          invoice_item_id: inserted.id,
          tax_type: 'SGST',
          rate: line.sgstRate,
          amount: line.sgstAmount,
        });
      }
      if (Number(line.igstAmount) > 0) {
        taxLines.push({
          organization_id: ctx.organization.id,
          invoice_id: invoice.id,
          invoice_item_id: inserted.id,
          tax_type: 'IGST',
          rate: line.igstRate,
          amount: line.igstAmount,
        });
      }
      if (Number(line.cessAmount) > 0) {
        taxLines.push({
          organization_id: ctx.organization.id,
          invoice_id: invoice.id,
          invoice_item_id: inserted.id,
          tax_type: 'CESS',
          rate: line.cessRate,
          amount: line.cessAmount,
        });
      }
    }

    if (taxLines.length > 0) {
      await ctx.supabase.from('invoice_tax_lines').insert(taxLines);
    }

    if (body?.finalizeImmediately === true) {
      const { data: invoiceNumber, error: finError } = await ctx.supabase.rpc(
        'finalize_invoice',
        { p_invoice_id: invoice.id },
      );
      if (finError) {
        return apiError(`Draft saved, but finalization failed: ${finError.message}`, 400);
      }
      return NextResponse.json(
        { invoice: { ...invoice, invoice_number: invoiceNumber, status: 'finalized' }, calculation: calc },
        { status: 201 },
      );
    }

    return NextResponse.json({ invoice, calculation: calc }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to create invoice', 500);
  }
}
