'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ExternalLink, MailCheck, RefreshCw } from 'lucide-react';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') ?? '';
  const initialDevUrl = searchParams.get('devVerifyUrl');
  const [email, setEmail] = useState(initialEmail);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(initialDevUrl);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function handleResend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setSending(true);
    try {
      const res = await fetch('/api/v1/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'Failed to resend verification email');
        return;
      }
      if (json.devVerifyUrl) {
        setDevVerifyUrl(json.devVerifyUrl);
      }
      setStatusMsg(json.message ?? 'Verification email sent! Please check your inbox.');
    } catch {
      setError('Network error while requesting verification email.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
      <div className="w-12 h-12 rounded-xl bg-[#EBF4FC] text-[#0F4C81] flex items-center justify-center mb-5">
        <MailCheck className="w-6 h-6" />
      </div>

      <h1 className="text-2xl font-bold text-slate-900">Verify your email</h1>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
        We prepared a verification link for{' '}
        <span className="font-semibold text-slate-900">{email || 'your email address'}</span>.
        Click the link in your inbox to activate your Techmithra GST Billing account.
      </p>

      {devVerifyUrl && (
        <div className="mt-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
          <div>
            <strong>Local Dev Mode:</strong> <code className="bg-amber-100 px-1 rounded">RESEND_API_KEY</code> is not set in <code className="bg-amber-100 px-1 rounded">apps/web/.env.local</code> yet. Click below to verify immediately, or add your Resend key and click Resend:
          </div>
          <a
            href={devVerifyUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-semibold"
          >
            <span>Verify Email Now</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {error && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {statusMsg}
        </div>
      )}

      <form onSubmit={handleResend} className="mt-6 space-y-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Email Address
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@business.in"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={sending}
          className="w-full inline-flex items-center justify-center gap-2 bg-[#0F4C81] hover:bg-[#0B3B65] disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg text-sm cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${sending ? 'animate-spin' : ''}`} />
          <span>{sending ? 'Sending...' : 'Resend Verification Email'}</span>
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
        <Link href="/login" className="text-[#0F4C81] font-semibold hover:underline">
          Back to Sign In
        </Link>
        <Link href="/register" className="hover:underline">
          Use a different email
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4">
      <Suspense fallback={<div className="text-sm text-slate-500">Loading...</div>}>
        <VerifyEmailContent />
      </Suspense>
    </div>
  );
}
