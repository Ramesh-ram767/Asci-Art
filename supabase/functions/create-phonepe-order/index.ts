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
    const planId = String(body?.planId ?? '');
    const requestMock = body?.mockMode === true;

    if (!['starter', 'pro', 'premium'].includes(planId)) {
      return jsonResponse(
        { error: 'Please choose starter, pro, or premium plan.' },
        400
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: plan, error: planErr } = await admin
      .from('subscription_plans')
      .select('id, name, price_inr, is_active')
      .eq('id', planId)
      .eq('is_active', true)
      .single();

    if (planErr || !plan || plan.price_inr <= 0) {
      return jsonResponse({ error: 'Selected plan is unavailable.' }, 404);
    }

    const cfg = getPhonePeV2Config();
    const merchantOrderId = `OLU-SUB-${crypto.randomUUID().replace(/-/g, '').slice(0, 18).toUpperCase()}`;

    // Development-only testable mock transaction (never activates paid subscription!)
    if (!cfg.configured && requestMock) {
      const allowMock = Deno.env.get('ALLOW_DEV_MOCK_PAYMENTS') === 'true';
      if (!allowMock) {
        return jsonResponse(
          {
            code: 'MERCHANT_NOT_ONBOARDED',
            error:
              'PhonePe merchant credentials are not configured yet. Live payments are disabled until merchant approval.',
            missingSecrets: cfg.missingFields,
          },
          503
        );
      }

      const { error: txErr } = await admin.from('payment_transactions').insert({
        user_id: user.id,
        plan_id: plan.id,
        merchant_order_id: merchantOrderId,
        amount_inr: plan.price_inr,
        status: 'pending',
        is_mock: true,
      });
      if (txErr) throw txErr;

      return jsonResponse({
        mode: 'dev_mock',
        merchantOrderId,
        planId: plan.id,
        amountInr: plan.price_inr,
        checkoutUrl: null,
        message:
          'Development mock transaction recorded (is_mock=true). Paid subscriptions never activate from mock transactions.',
      });
    }

    if (!cfg.configured) {
      return jsonResponse(
        {
          code: 'MERCHANT_NOT_ONBOARDED',
          error:
            'PhonePe merchant API credentials are pending onboarding. Live checkout will activate after PHONEPE_MERCHANT_ID, PHONEPE_CLIENT_ID, and PHONEPE_CLIENT_SECRET are configured.',
          missingSecrets: cfg.missingFields,
        },
        503
      );
    }

    const { error: insertErr } = await admin.from('payment_transactions').insert({
      user_id: user.id,
      plan_id: plan.id,
      merchant_order_id: merchantOrderId,
      amount_inr: plan.price_inr,
      status: 'pending',
      is_mock: false,
    });
    if (insertErr) throw insertErr;

    const accessToken = await fetchPhonePeOAuthToken(cfg);
    const appBaseUrl = Deno.env.get('APP_BASE_URL') || 'http://localhost:5173';
    const setupRes = await fetch(`${cfg.apiBaseUrl}/subscriptions/v2/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `O-Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        merchantOrderId,
        amount: plan.price_inr * 100,
        expireAfter: 1200,
        paymentFlow: {
          type: 'SUBSCRIPTION_SETUP',
          merchantSubscriptionId: merchantOrderId,
          authWorkflowType: 'TRANSACTION',
          amountType: 'FIXED',
          maxAmount: plan.price_inr * 100,
          frequency: 'MONTHLY',
          paymentMode: { type: 'UPI_COLLECT' },
        },
        redirectUrl: `${appBaseUrl}/?sub_order=${merchantOrderId}`,
      }),
    });

    const setupJson = (await setupRes.json().catch(() => ({}))) as {
      orderId?: string;
      redirectUrl?: string;
      message?: string;
    };

    if (!setupRes.ok) {
      await admin
        .from('payment_transactions')
        .update({ status: 'failed' })
        .eq('merchant_order_id', merchantOrderId);
      return jsonResponse(
        {
          code: 'PHONEPE_SETUP_FAILED',
          error:
            setupJson?.message ||
            `PhonePe Subscription setup failed (HTTP ${setupRes.status}).`,
        },
        502
      );
    }

    if (setupJson?.orderId) {
      await admin
        .from('payment_transactions')
        .update({ phonepe_order_id: setupJson.orderId })
        .eq('merchant_order_id', merchantOrderId);
    }

    return jsonResponse({
      mode: cfg.environment,
      merchantOrderId,
      phonepeOrderId: setupJson?.orderId ?? null,
      planId: plan.id,
      amountInr: plan.price_inr,
      checkoutUrl: setupJson?.redirectUrl ?? null,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Order creation failed.' },
      500
    );
  }
});
