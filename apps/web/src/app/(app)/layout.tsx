import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { requireTenantContext, TenantAuthError } from '@/lib/supabase/tenant';

export const dynamic = 'force-dynamic';

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let ctx;
  try {
    ctx = await requireTenantContext();
  } catch (err) {
    if (err instanceof TenantAuthError && err.status === 404) {
      redirect('/onboarding');
    }
    redirect('/login');
  }

  return (
    <AppShell
      organizationId={ctx.organization.id}
      organizationName={ctx.organization.name}
      organizationGstin={ctx.organization.gstin}
      organizationStateCode={ctx.organization.state_code}
      role={ctx.role}
      mode={ctx.mode}
      organizations={ctx.organizations}
    >
      {children}
    </AppShell>
  );
}
