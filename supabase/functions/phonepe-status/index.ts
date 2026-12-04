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
    } = await userClient.auth.getUser();
    if (!user) return jsonResponse({ error: 'Authentication required.' }, 401);

    const { orderId } = await req.json();
    if (!orderId) return jsonResponse({ error: 'Missing orderId.' }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: order } = await admin
      .from('payment_orders')
      .select('*')
      .eq('gateway_order_id', orderId)
      .eq('user_id', user.id)
      .single();

    if (!order) return jsonResponse({ error: 'Order not found.' }, 404);
    if (order.status === 'paid') {
      return jsonResponse({ status: 'paid', order });
    }

    const merchantId = Deno.env.get('PHONEPE_MERCHANT_ID') ?? '';
    const saltKey = Deno.env.get('PHONEPE_SALT_KEY') ?? '';
    const saltIndex = Deno.env.get('PHONEPE_SALT_INDEX') ?? '1';
    const envMode = Deno.env.get('PHONEPE_ENV') === 'production' ? 'production' : 'sandbox';

    if (!merchantId || !saltKey) {
      return jsonResponse(
        { status: order.status, code: 'GATEWAY_NOT_CONFIGURED' },
        503
      );
    }

    const statusPath = `/pg/v1/status/${merchantId}/${orderId}`;
    const statusVerify = `${await sha256Hex(statusPath + saltKey)}###${saltIndex}`;
    const host =
      envMode === 'production'
        ? 'https://api.phonepe.com/apis/hermes'
        : 'https://api-preprod.phonepe.com/apis/pg-sandbox';

    const pgRes = await fetch(`${host}${statusPath}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-VERIFY': statusVerify,
        'X-MERCHANT-ID': merchantId,
      },
    });
    const pgJson = await pgRes.json();

    if (pgJson?.success && pgJson?.code === 'PAYMENT_SUCCESS') {
      const sub = await admin.rpc('activate_subscription_from_order', {
        p_gateway_order_id: orderId,
        p_gateway_payment_id: String(pgJson?.data?.transactionId ?? ''),
      });
      return jsonResponse({ status: 'paid', subscription: sub.data });
    }

    if (pgJson?.code === 'PAYMENT_ERROR' || pgJson?.code === 'PAYMENT_DECLINED') {
      await admin
        .from('payment_orders')
        .update({ status: 'failed' })
        .eq('id', order.id);
      return jsonResponse({ status: 'failed', message: pgJson?.message });
    }

    return jsonResponse({ status: 'pending' });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Status check failed.' },
      500
    );
  }
});
