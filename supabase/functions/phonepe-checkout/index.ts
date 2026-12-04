import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const authHeader = req.headers.get('Authorization') ?? '';

    if (!supabaseUrl || !serviceRoleKey || !authHeader) {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !user) {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }

    const merchantId = Deno.env.get('PHONEPE_MERCHANT_ID') ?? '';
    const saltKey = Deno.env.get('PHONEPE_SALT_KEY') ?? '';
    const saltIndex = Deno.env.get('PHONEPE_SALT_INDEX') ?? '1';
    const envMode = Deno.env.get('PHONEPE_ENV') === 'production' ? 'production' : 'sandbox';

    if (!merchantId || !saltKey) {
      return jsonResponse(
        {
          code: 'GATEWAY_NOT_CONFIGURED',
          error:
            'PhonePe Payment Gateway merchant credentials (PHONEPE_MERCHANT_ID, PHONEPE_SALT_KEY, PHONEPE_SALT_INDEX) are not configured in Supabase Edge Function secrets yet.',
        },
        503
      );
    }

    const { planType, redirectUrl } = await req.json();
    if (planType !== 'weekly' && planType !== 'monthly') {
      return jsonResponse({ error: 'Invalid subscription plan.' }, 400);
    }

    const amountInr = planType === 'weekly' ? 20 : 100;
    const amountPaise = amountInr * 100;
    const merchantTransactionId = `OLU_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { error: orderErr } = await admin.from('payment_orders').insert({
      user_id: user.id,
      gateway: 'phonepe',
      gateway_order_id: merchantTransactionId,
      amount: amountInr,
      currency: 'INR',
      status: 'pending',
      plan_type: planType,
    });

    if (orderErr) {
      throw new Error(`Could not create payment order: ${orderErr.message}`);
    }

    const webhookUrl = `${supabaseUrl}/functions/v1/phonepe-webhook`;
    const phonePePayload = {
      merchantId,
      merchantTransactionId,
      merchantUserId: user.id.replace(/-/g, '').slice(0, 32),
      amount: amountPaise,
      redirectUrl: redirectUrl || `${supabaseUrl}`,
      redirectMode: 'REDIRECT',
      callbackUrl: webhookUrl,
      paymentInstrument: { type: 'PAY_PAGE' },
    };

    const base64Payload = btoa(JSON.stringify(phonePePayload));
    const apiEndpoint = '/pg/v1/pay';
    const checksum = `${await sha256Hex(base64Payload + apiEndpoint + saltKey)}###${saltIndex}`;

    const host =
      envMode === 'production'
        ? 'https://api.phonepe.com/apis/hermes'
        : 'https://api-preprod.phonepe.com/apis/pg-sandbox';

    const pgRes = await fetch(`${host}${apiEndpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VERIFY': checksum,
      },
      body: JSON.stringify({ request: base64Payload }),
    });

    const pgData = await pgRes.json();
    if (!pgRes.ok || !pgData?.success) {
      await admin
        .from('payment_orders')
        .update({ status: 'failed' })
        .eq('gateway_order_id', merchantTransactionId);

      return jsonResponse(
        {
          error:
            pgData?.message ||
            'PhonePe checkout initiation failed. Verify merchant credentials and environment.',
        },
        502
      );
    }

    return jsonResponse({
      orderId: merchantTransactionId,
      amountInr,
      planType,
      environment: envMode,
      checkoutUrl: pgData?.data?.instrumentResponse?.redirectInfo?.url ?? null,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Checkout error.' },
      500
    );
  }
});
