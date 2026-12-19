import { NextRequest, NextResponse } from 'next/server';
import { createExpenseSchema } from '@techmithra/validation';
import { newUuid, readLocalStore, writeLocalStore } from '@/lib/local/store';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';
import { apiError } from '@/lib/utils';

export async function GET() {
  try {
    const ctx = await requireTenantContext();

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const categories = store.expense_categories
        .filter((c) => c.organization_id === ctx.organization.id)
        .sort((a, b) => a.name.localeCompare(b.name));
      const expenses = store.expenses
        .filter((e) => e.organization_id === ctx.organization.id)
        .sort((a, b) => b.expense_date.localeCompare(a.expense_date))
        .map((e) => {
          const cat = e.category_id
            ? categories.find((c) => c.id === e.category_id)
            : null;
          return {
            ...e,
            expense_categories: cat ? { name: cat.name } : null,
          };
        });
      return NextResponse.json({ expenses, categories });
    }

    const [{ data: expenses, error }, { data: categories }] = await Promise.all([
      ctx.supabase
        .from('expenses')
        .select('*, expense_categories(name)')
        .eq('organization_id', ctx.organization.id)
        .order('expense_date', { ascending: false })
        .limit(150),
      ctx.supabase
        .from('expense_categories')
        .select('id, name')
        .eq('organization_id', ctx.organization.id)
        .order('name'),
    ]);

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ expenses: expenses ?? [], categories: categories ?? [] });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to load expenses', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantContext('expense:manage');
    const body = await request.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) return apiError('Validation failed', 400, parsed.error.flatten());

    const d = parsed.data;

    if (ctx.mode === 'local' || !ctx.supabase) {
      const store = readLocalStore();
      const expense = {
        id: newUuid(),
        organization_id: ctx.organization.id,
        category_id: d.categoryId ?? null,
        expense_date: d.expenseDate,
        payment_method: d.paymentMethod,
        amount: d.amount,
        description: d.description,
        reference: d.reference ?? null,
        created_at: new Date().toISOString(),
      };
      store.expenses.push(expense);
      writeLocalStore(store);
      return NextResponse.json({ expense }, { status: 201 });
    }

    const { data, error } = await ctx.supabase
      .from('expenses')
      .insert({
        organization_id: ctx.organization.id,
        category_id: d.categoryId ?? null,
        expense_date: d.expenseDate,
        payment_method: d.paymentMethod,
        amount: d.amount,
        description: d.description,
        reference: d.reference ?? null,
        created_by: ctx.user.id,
      })
      .select()
      .single();

    if (error) return apiError(error.message, 400);
    return NextResponse.json({ expense: data }, { status: 201 });
  } catch (err) {
    if (err instanceof TenantAuthError) return apiError(err.message, err.status);
    return apiError('Failed to record expense', 500);
  }
}
