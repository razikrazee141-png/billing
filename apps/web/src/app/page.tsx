import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Check,
  FileCheck2,
  FileText,
  IndianRupee,
  Layers3,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';

const MODULES = [
  {
    icon: FileCheck2,
    number: '01',
    title: 'GST invoicing',
    copy: 'Create clear tax invoices with live CGST, SGST, IGST, and discount calculations.',
  },
  {
    icon: Boxes,
    number: '02',
    title: 'Stock with a ledger',
    copy: 'See stock movement alongside your products, purchases, and sales.',
  },
  {
    icon: Users,
    number: '03',
    title: 'Customer accounts',
    copy: 'Keep customer details, invoices, and outstanding balances together.',
  },
  {
    icon: BarChart3,
    number: '04',
    title: 'Business reporting',
    copy: 'Review sales, payments, expenses, and GST summaries from one workspace.',
  },
];

export default function HomePage() {
  return (
    <div className="marketing-page">
      <header className="marketing-header">
        <div className="marketing-header-inner">
          <Link href="/" className="marketing-brand" aria-label="Techmithra home">
            <span className="marketing-brand-mark">TM</span>
            <span className="marketing-brand-copy">
              <span>Techmithra</span>
              <small>GST billing suite</small>
            </span>
          </Link>
          <nav className="marketing-nav" aria-label="Primary navigation">
            <a href="#platform">Platform</a>
            <a href="#workflow">How it works</a>
          </nav>
          <div className="marketing-header-actions">
            <Link href="/login" className="marketing-login">Sign in</Link>
            <Link href="/register" className="marketing-header-cta">
              Get started <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="marketing-hero">
          <div className="marketing-hero-inner">
            <div className="marketing-hero-copy">
              <div className="marketing-overline">
                <Sparkles className="h-3.5 w-3.5" />
                Made for everyday business
              </div>
              <h1>
                Billing that keeps
                <span> your business in flow.</span>
              </h1>
              <p className="marketing-hero-lede">
                Create GST invoices, keep an eye on stock, and understand what is owed —
                without losing time between tools.
              </p>
              <div className="marketing-hero-actions">
                <Link href="/register" className="marketing-button-primary">
                  Start with your business <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/login" className="marketing-button-secondary">
                  Sign in to workspace
                </Link>
              </div>
              <div className="marketing-assurance">
                <span><Check className="h-3.5 w-3.5" /> GST-aware calculations</span>
                <span><Check className="h-3.5 w-3.5" /> Business data in one place</span>
              </div>
            </div>

            <div className="marketing-preview-wrap" aria-label="Sample invoice preview">
              <div className="marketing-preview-glow" />
              <div className="marketing-preview-card">
                <div className="marketing-preview-top">
                  <div className="marketing-preview-brand">
                    <span className="marketing-preview-monogram">S</span>
                    <span><strong>Sample Store</strong><small>Tax invoice preview</small></span>
                  </div>
                  <span className="marketing-preview-status"><span /> Draft</span>
                </div>
                <div className="marketing-preview-meta">
                  <div><small>INVOICE NUMBER</small><strong>TM/2026-27/00142</strong></div>
                  <div><small>PLACE OF SUPPLY</small><strong>Karnataka · 29</strong></div>
                </div>
                <div className="marketing-preview-table">
                  <div className="marketing-preview-row marketing-preview-table-head">
                    <span>Item</span><span>Qty</span><span>Amount</span>
                  </div>
                  <div className="marketing-preview-row">
                    <span><strong>Receipt printer</strong><small>HSN 8443 · GST 18%</small></span><span>2</span><span>₹10,620</span>
                  </div>
                  <div className="marketing-preview-row">
                    <span><strong>Barcode scanner</strong><small>HSN 8471 · GST 18%</small></span><span>1</span><span>₹2,950</span>
                  </div>
                </div>
                <div className="marketing-preview-totals">
                  <div><span>Taxable value</span><strong>₹11,500.00</strong></div>
                  <div><span>CGST + SGST</span><strong>₹2,070.00</strong></div>
                  <div className="marketing-preview-grand"><span>Invoice total</span><strong>₹13,570.00</strong></div>
                </div>
                <div className="marketing-preview-footer">
                  <span><ShieldCheck className="h-4 w-4" /> Live GST preview</span>
                  <span><FileText className="h-4 w-4" /> Ready to save</span>
                </div>
              </div>
              <div className="marketing-float-card">
                <span className="marketing-float-icon"><IndianRupee className="h-4 w-4" /></span>
                <span><small>Every line, accounted for</small><strong>Precise GST totals</strong></span>
              </div>
            </div>
          </div>
        </section>

        <section className="marketing-trust-strip" aria-label="Platform highlights">
          <div className="marketing-trust-inner">
            <span className="marketing-trust-label">A more connected way to manage</span>
            <span><FileText className="h-4 w-4" /> Invoices</span>
            <span><Boxes className="h-4 w-4" /> Inventory</span>
            <span><Users className="h-4 w-4" /> Customers</span>
            <span><BarChart3 className="h-4 w-4" /> Reports</span>
          </div>
        </section>

        <section id="platform" className="marketing-modules">
          <div className="marketing-section-heading">
            <div>
              <div className="marketing-section-kicker">One connected workspace</div>
              <h2>Less switching. More clarity.</h2>
            </div>
            <p>Bring the essential parts of day-to-day billing and operations into one thoughtful workspace.</p>
          </div>
          <div className="marketing-module-grid">
            {MODULES.map((module) => (
              <article className="marketing-module-card" key={module.number}>
                <div className="marketing-module-top">
                  <span className="marketing-module-icon"><module.icon className="h-5 w-5" /></span>
                  <span className="marketing-module-number">{module.number}</span>
                </div>
                <h3>{module.title}</h3>
                <p>{module.copy}</p>
                <div className="marketing-module-rule" />
              </article>
            ))}
          </div>
        </section>

        <section id="workflow" className="marketing-workflow">
          <div className="marketing-workflow-copy">
            <div className="marketing-section-kicker marketing-section-kicker-light">Designed for daily use</div>
            <h2>From first item to a clearer close of day.</h2>
            <p>Start with your business profile, add the details you need, and keep invoices and operations moving as your workday unfolds.</p>
            <Link href="/register" className="marketing-workflow-link">Set up your workspace <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="marketing-workflow-steps">
            <div className="marketing-step">
              <span className="marketing-step-number">01</span>
              <span><strong>Set up your business</strong><small>Add your business identity and GST profile.</small></span>
            </div>
            <div className="marketing-step">
              <span className="marketing-step-number">02</span>
              <span><strong>Build your catalogue</strong><small>Keep products, services, and customers close.</small></span>
            </div>
            <div className="marketing-step">
              <span className="marketing-step-number">03</span>
              <span><strong>Stay on top of activity</strong><small>Review invoices, payments, and stock in one place.</small></span>
            </div>
          </div>
        </section>

        <section className="marketing-closing">
          <div className="marketing-closing-icon"><Layers3 className="h-5 w-5" /></div>
          <div>
            <div className="marketing-section-kicker">A more composed workday</div>
            <h2>Bring your billing into focus.</h2>
          </div>
          <Link href="/register" className="marketing-button-primary">Create your workspace <ArrowRight className="h-4 w-4" /></Link>
        </section>
      </main>

      <footer className="marketing-footer">
        <Link href="/" className="marketing-brand" aria-label="Techmithra home">
          <span className="marketing-brand-mark">TM</span>
          <span className="marketing-brand-copy"><span>Techmithra</span><small>GST billing suite</small></span>
        </Link>
        <span>Billing, stock, and business activity — together.</span>
        <span>© {new Date().getFullYear()} Techmithra</span>
      </footer>
    </div>
  );
}
