import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Techmithra GST Billing — Smart Billing. Simple Business.',
  description:
    'Multi-tenant GST billing, inventory ledger, invoicing, and business management platform for Indian businesses.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
