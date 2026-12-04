import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  corsHeaders,
  fetchPhonePeOAuthToken,
  getPhonePeV2Config,
  jsonResponse,
} from '../_shared/phonepeV2.ts';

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

    const body = await req.json();
    const merchantOrderId = String(body?.merchantOrderId ?? '').trim();
    if (!merchantOrderId) {
      return jsonResponse({ error: 'merchantOrderId is required.' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: tx } = await admin
      .from('payment_transactions')
      .select('*')
      .eq('merchant_order_id', merchantOrderId)
      .eq('user_id', user.id)
      .single();

    if (!tx) {
      return jsonResponse({ error: 'Payment transaction not found.' }, 404);
    }

    // Never allow mock transactions to activate paid plans
    if (tx.is_mock) {
      return jsonResponse({
        status: 'mock_pending',
        isMock: true,
        activated: false,
        message:
          'Mock transaction verified in development mode. Paid plans only activate from verified real PhonePe merchant responses.',
      });
    }

    if (tx.status === 'completed') {
      return jsonResponse({ status: 'completed', activated: true });
    }

    const cfg = getPhonePeV2Config();
    if (!cfg.configured) {
      return jsonResponse(
        {
          code: 'MERCHANT_NOT_ONBOARDED',
          status: tx.status,
          activated: false,
          error: 'PhonePe merchant credentials are not configured yet.',
        },
        503
      );
    }

    const accessToken = await fetchPhonePeOAuthToken(cfg);
    const statusRes = await fetch(
      `${cfg.apiBaseUrl}/subscriptions/v2/${encodeURIComponent(merchantOrderId)}/status`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `O-Bearer ${accessToken}`,
        },
      }
    );

    const statusJson = (await statusRes.json().catch(() => ({}))) as {
      state?: string;
      subscriptionId?: string;
      amount?: number;
      transactionId?: string;
      message?: string;
    };

    if (!statusRes.ok) {
      return jsonResponse(
        {
          status: tx.status,
          activated: false,
          error:
            statusJson?.message ||
            `PhonePe status check failed (HTTP ${statusRes.status}).`,
        },
        502
      );
    }

    const state = String(statusJson?.state ?? '').toUpperCase();
    // Verify amount matches server-side plan amount (paise -> INR) when returned
    if (
      typeof statusJson.amount === 'number' &&
      statusJson.amount !== tx.amount_inr * 100
    ) {
      await admin
        .from('payment_transactions')
        .update({ status: 'failed' })
        .eq('id', tx.id);
      return jsonResponse(
        {
          status: 'failed',
          activated: false,
          error: 'Payment amount mismatch detected during verification.',
        },
        400
      );
    }

    if (state === 'ACTIVE' || state === 'COMPLETED') {
      await admin.rpc('activate_subscription_transaction_server', {
        p_merchant_order_id: merchantOrderId,
        p_phonepe_tx_id: String(statusJson.transactionId ?? merchantOrderId),
        p_phonepe_sub_id: statusJson.subscriptionId ?? null,
      });
      return jsonResponse({ status: 'completed', activated: true });
    }

    if (state === 'FAILED' || state === 'CANCELLED' || state === 'EXPIRED') {
      await admin
        .from('payment_transactions')
        .update({ status: state === 'CANCELLED' ? 'cancelled' : 'failed' })
        .eq('id', tx.id);
      return jsonResponse({ status: state.toLowerCase(), activated: false });
    }

    return jsonResponse({ status: 'pending', activated: false });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Verification failed.' },
      500
    );
  }
});
