// Supabase Edge Function: payment-webhook
// Verifies HMAC-SHA256 provider webhook signatures before calling service_role
// settle_payment_webhook RPC to record idempotent escrow/charity payment settlements.
// @ts-expect-error Deno std/esm import at Supabase Edge runtime
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response> | Response): void;
};

async function verifyHmacSha256Hex(
  secret: string,
  payload: string,
  providedHex: string,
): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const expectedHex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (expectedHex.length !== providedHex.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expectedHex.length; i++) {
    mismatch |= expectedHex.charCodeAt(i) ^ providedHex.charCodeAt(i);
  }
  return mismatch === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    const rawBody = await req.text();
    const webhookSecret = Deno.env.get('PAYMENT_WEBHOOK_SECRET');
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!webhookSecret) {
      return new Response(
        JSON.stringify({ error: 'PAYMENT_WEBHOOK_SECRET is not configured.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const signatureHeader =
      req.headers.get('x-razorpay-signature') ??
      req.headers.get('x-surplusly-signature') ??
      '';

    const signatureValid = await verifyHmacSha256Hex(
      webhookSecret,
      rawBody,
      signatureHeader.trim().toLowerCase(),
    );

    const payload = JSON.parse(rawBody) as {
      provider?: string;
      event_id?: string;
      event_type?: string;
      entity_kind?: 'non_food' | 'charity';
      provider_order_id?: string;
      provider_payment_id?: string;
      outcome?: 'succeeded' | 'failed';
    };

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data, error } = await adminClient.rpc('settle_payment_webhook', {
      p_provider: payload.provider ?? 'razorpay',
      p_event_id: payload.event_id ?? '',
      p_event_type: payload.event_type ?? 'payment.captured',
      p_signature_valid: signatureValid,
      p_entity_kind: payload.entity_kind ?? 'non_food',
      p_provider_order_id: payload.provider_order_id ?? '',
      p_provider_payment_id: payload.provider_payment_id ?? '',
      p_outcome: payload.outcome ?? 'failed',
      p_payload: payload,
    });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: signatureValid ? 400 : 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ settled: Boolean(data) }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Invalid webhook payload' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }
});
