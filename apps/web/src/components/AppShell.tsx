'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Building2,
  CreditCard,
  FilePlus2,
  FileText,
  LayoutDashboard,
  Menu,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import type { OrganizationRole } from '@techmithra/shared-types';

interface AppShellProps {
  organizationName: string;
  organizationId: string;
  organizationGstin: string | null;
  organizationStateCode: string;
  role: OrganizationRole;
  mode: 'supabase' | 'local';
  organizations: Array<{ id: string; name: string; role: OrganizationRole }>;
  children: React.ReactNode;
}

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [{ href: '/dashboard', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    label: 'Sales',
    items: [
      { href: '/invoices', label: 'Invoices', icon: FileText },
      { href: '/customers', label: 'Customers', icon: Users },
      { href: '/payments', label: 'Payments', icon: CreditCard },
    ],
  },
  {
    label: 'Operations',
    items: [
      { href: '/products', label: 'Products', icon: Package },
      { href: '/inventory', label: 'Inventory', icon: Warehouse },
      { href: '/suppliers', label: 'Suppliers', icon: Truck },
      { href: '/purchases', label: 'Purchases', icon: ShoppingBag },
      { href: '/expenses', label: 'Expenses', icon: Receipt },
    ],
  },
  {
    label: 'Manage',
    items: [
      { href: '/reports', label: 'GST & Reports', icon: BarChart3 },
      { href: '/settings', label: 'Business settings', icon: Settings },
    ],
  },
];

export function AppShell({
  organizationName,
  organizationId,
  organizationGstin,
  organizationStateCode,
  role,
  mode,
  organizations,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pageTitle =
    pathname === '/invoices/new'
      ? 'Create invoice'
      : NAV_GROUPS.flatMap((group) => group.items).find(
          (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
        )?.label ?? 'Business workspace';
  const initials = organizationName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  async function handleOrgSwitch(newOrgId: string) {
    if (newOrgId === organizationId) return;
    const res = await fetch('/api/v1/businesses/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId: newOrgId }),
    });
    if (res.ok) router.refresh();
  }

  const navContent = (
    <div className="workspace-sidebar-inner">
      <div className="workspace-brand">
        <Link href="/" className="workspace-brand-link" aria-label="Techmithra home">
          <span className="workspace-brand-mark">TM</span>
          <span className="workspace-brand-copy">
            <span className="workspace-brand-name">Techmithra</span>
            <span className="workspace-brand-caption">Business suite</span>
          </span>
        </Link>
        <span className="workspace-brand-edition">GST</span>
      </div>

      <div className="workspace-org-card">
        <div className="workspace-org-topline">
          <span className="workspace-eyebrow">Current business</span>
          <Building2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <select
          value={organizationId}
          onChange={(event) => handleOrgSwitch(event.target.value)}
          aria-label="Switch active business"
          className="workspace-org-select"
        >
          {organizations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </select>
        <div className="workspace-org-meta">
          <span className="workspace-org-avatar">{initials || 'TM'}</span>
          <span className="workspace-org-details">
            <span className="workspace-org-gstin">
              {organizationGstin || 'GST profile not added'}
            </span>
            <span className="workspace-org-state">State {organizationStateCode}</span>
          </span>
          <span className="workspace-role-pill">{role.replace('_', ' ')}</span>
        </div>
        <Link href="/onboarding" className="workspace-add-business">
          + Add another business
        </Link>
      </div>

      <nav className="workspace-navigation" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div className="workspace-nav-group" key={group.label}>
            <div className="workspace-nav-label">{group.label}</div>
            <div className="workspace-nav-items">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`workspace-nav-link${active ? ' is-active' : ''}`}
                  >
                    <item.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    <span>{item.label}</span>
                    {active && <span className="workspace-nav-indicator" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="workspace-sidebar-footer">
        <div className="workspace-connection">
          <span className="workspace-connection-dot" />
          <span>{mode === 'local' ? 'Local workspace' : 'Supabase connected'}</span>
        </div>
        <div className="workspace-footer-note">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Secure business workspace
        </div>
      </div>
    </div>
  );

  return (
    <div className="workspace-shell">
      <aside className="workspace-desktop-sidebar no-print">{navContent}</aside>

      {mobileOpen && (
        <div className="workspace-mobile-drawer no-print">
          <button
            type="button"
            className="workspace-drawer-backdrop"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          />
          <div className="workspace-mobile-sidebar">
            <button
              type="button"
              className="workspace-drawer-close"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {navContent}
          </div>
        </div>
      )}

      <div className="workspace-main">
        <header className="workspace-topbar no-print">
          <div className="workspace-topbar-left">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="workspace-menu-button"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="workspace-breadcrumb">BUSINESS WORKSPACE</div>
              <h1 className="workspace-page-title">{pageTitle}</h1>
            </div>
          </div>

          <div className="workspace-topbar-actions">
            <Link href="/reports" className="workspace-secondary-action">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>GST summary</span>
            </Link>
            <Link href="/invoices/new" className="workspace-primary-action">
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>New invoice</span>
            </Link>
          </div>
        </header>

        <main className="workspace-content">{children}</main>
      </div>
    </div>
  );
}
