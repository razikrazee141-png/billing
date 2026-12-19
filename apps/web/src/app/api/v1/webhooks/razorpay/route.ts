import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { apiError } from '@/lib/utils';

/**
 * Razorpay Webhook Endpoint
 * Verifies X-Razorpay-Signature via HMAC-SHA256 before trusting any payment event.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return apiError('Razorpay webhook secret is not configured on server.', 503);
  }

  const signature = request.headers.get('x-razorpay-signature');
  if (!signature) {
    return apiError('Missing X-Razorpay-Signature header', 401);
  }

  const rawBody = await request.text();
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expectedSignature, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return apiError('Invalid webhook signature', 401);
  }

  const event = JSON.parse(rawBody) as { event?: string };
  return NextResponse.json({ received: true, event: event.event ?? 'unknown' });
}
