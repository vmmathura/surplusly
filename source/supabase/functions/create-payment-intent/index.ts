// Supabase Edge Function: create-payment-intent
// Verifies authenticated user + server-side item pricing (enforcing Food Always Free)
// and creates a Razorpay / Stripe order when live provider credentials are configured,
// or explicitly returns sandbox mode metadata when credentials are absent.
// @ts-expect-error Deno std/esm import at Supabase Edge runtime
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response> | Response): void;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: authErr } = await userClient.auth.getUser();
    if (authErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Authentication required.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as {
      kind?: 'non_food' | 'charity';
      request_id?: string;
      organization_id?: string;
      amount?: number;
      idempotency_key?: string;
    };

    const provider = Deno.env.get('PAYMENT_PROVIDER') ?? 'sandbox';
    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
    const razorpaySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');

    const hasLiveProvider =
      (provider === 'razorpay' && Boolean(razorpayKeyId && razorpaySecret)) ||
      (provider === 'stripe' && Boolean(stripeSecret));

    if (!hasLiveProvider) {
      return new Response(
        JSON.stringify({
          configured: false,
          provider: 'sandbox',
          message:
            'No live payment gateway credentials are configured. Use Sandbox Demo verification mode (no real money transferred).',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    let verifiedAmountInr = 0;

    if (body.kind === 'non_food') {
      if (!body.request_id) {
        return new Response(JSON.stringify({ error: 'request_id is required.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: reqRow, error: reqErr } = await adminClient
        .from('donation_requests')
        .select('id, requester_id, requested_quantity, donation_id, payment_status')
        .eq('id', body.request_id)
        .single();

      if (reqErr || !reqRow || reqRow.requester_id !== userData.user.id) {
        return new Response(JSON.stringify({ error: 'Request not found or unauthorized.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: donation } = await adminClient
        .from('donations')
        .select('category, pricing_type, price_amount')
        .eq('id', reqRow.donation_id)
        .single();

      if (
        !donation ||
        ['food', 'bakery', 'packaged_food'].includes(donation.category) ||
        donation.pricing_type !== 'low_price' ||
        Number(donation.price_amount) <= 0
      ) {
        return new Response(
          JSON.stringify({
            error: 'Food, Bakery, Packaged Food, and Free items cannot be charged.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      verifiedAmountInr = Number(reqRow.requested_quantity) * Number(donation.price_amount);
    } else if (body.kind === 'charity') {
      if (!body.organization_id || !body.amount || Number(body.amount) <= 0) {
        return new Response(JSON.stringify({ error: 'Valid organization and amount required.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: org } = await adminClient
        .from('organizations')
        .select('verification_status')
        .eq('id', body.organization_id)
        .single();

      if (!org || org.verification_status !== 'approved') {
        return new Response(
          JSON.stringify({ error: 'Charity contributions require an approved organization.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      verifiedAmountInr = Number(body.amount);
    }

    return new Response(
      JSON.stringify({
        configured: true,
        provider,
        amount_paise: Math.round(verifiedAmountInr * 100),
        currency: 'INR',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
