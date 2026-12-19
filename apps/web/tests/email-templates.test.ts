import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAuthEmailContent,
  buildSupabaseVerifyUrl,
  escapeHtml,
} from '../src/lib/email/templates.ts';

test('buildSupabaseVerifyUrl constructs exact Supabase /auth/v1/verify URL', () => {
  const url = buildSupabaseVerifyUrl({
    supabaseUrl: 'https://demo.supabase.co/',
    tokenHash: 'hash123',
    type: 'signup',
    redirectTo: 'https://billing.techmithra.in/auth/callback',
  });

  assert.equal(
    url,
    'https://demo.supabase.co/auth/v1/verify?token=hash123&type=signup&redirect_to=https%3A%2F%2Fbilling.techmithra.in%2Fauth%2Fcallback',
  );
});

test('buildAuthEmailContent escapes HTML in user names and renders verification CTA', () => {
  const rendered = buildAuthEmailContent({
    actionType: 'signup',
    recipientEmail: 'owner@example.in',
    fullName: '<script>alert(1)</script>Rajesh',
    token: '482910',
    confirmationUrl: 'https://demo.supabase.co/auth/v1/verify?token=abc&type=signup',
  });

  assert.equal(rendered.subject, 'Verify your email — Techmithra GST Billing');
  assert.equal(rendered.html.includes('<script>'), false);
  assert.equal(rendered.html.includes(escapeHtml('<script>alert(1)</script>Rajesh')), true);
  assert.equal(rendered.html.includes('482910'), true);
  assert.equal(rendered.html.includes('Verify Email Address'), true);
});
