'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNeedsVerification(false);
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'Sign in failed');
        if (json.details?.code === 'email_not_verified') {
          setNeedsVerification(true);
        }
        return;
      }
      router.push(json.redirectTo || '/dashboard');
      router.refresh();
    } catch {
      setError('Unable to sign in right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <Link href="/" className="inline-flex items-center gap-2 mb-6">
          <div className="w-8 h-8 rounded-lg bg-[#0F4C81] text-white font-bold flex items-center justify-center text-xs">
            TM
          </div>
          <span className="font-bold text-slate-900">Techmithra GST Billing</span>
        </Link>

        <h1 className="text-2xl font-bold text-slate-900">Sign in to your business</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access invoices, inventory, and GST reports.
        </p>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            <div>{error}</div>
            {needsVerification && (
              <Link
                href={`/verify-email?email=${encodeURIComponent(email)}`}
                className="inline-block mt-1.5 font-semibold underline text-red-800"
              >
                Verify or resend verification email →
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@business.in"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-slate-700">Password</label>
              <Link href="/forgot-password" className="text-xs text-[#0F4C81] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#0F4C81] hover:bg-[#0B3B65] disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors cursor-pointer"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New to Techmithra?{' '}
          <Link href="/register" className="text-[#0F4C81] font-semibold hover:underline">
            Create an account
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-slate-500">
          Didn&apos;t receive your confirmation link?{' '}
          <Link href="/verify-email" className="text-[#0F4C81] hover:underline">
            Resend verification email
          </Link>
        </p>
      </div>
    </div>
  );
}
