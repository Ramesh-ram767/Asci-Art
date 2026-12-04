import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  fetchPhonePeOAuthToken,
  getPhonePeV2Config,
  sha256Hex,
} from '../_shared/phonepeV2.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response('Gateway unconfigured', { status: 503 });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const xVerifyHeader = req.headers.get('X-VERIFY') ?? '';
    const authHeader = req.headers.get('Authorization') ?? '';
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    // ── Path A: PhonePe v2 Subscription / AutoPay Webhook ────────────────────
    if (!xVerifyHeader && authHeader) {
      const cfg = getPhonePeV2Config();
      const whUser = Deno.env.get('PHONEPE_WEBHOOK_USERNAME')?.trim() ?? '';
      const whPass = Deno.env.get('PHONEPE_WEBHOOK_PASSWORD')?.trim() ?? '';
      if (!cfg.configured || !whUser || !whPass) {
        return new Response('Webhook credentials unconfigured', { status: 503 });
      }

      const expectedAuth = await sha256Hex(`${whUser}:${whPass}`);
      const provided = authHeader.replace(/^SHA256\s+/i, '').trim();
      if (provided !== expectedAuth) {
        return new Response('Invalid webhook authorization', { status: 401 });
      }

      const payloadData = (body?.payload ?? body) as Record<string, unknown>;
      const merchantOrderId = String(
        payloadData?.merchantOrderId ?? payloadData?.merchantSubscriptionId ?? ''
      ).trim();
      if (!merchantOrderId) {
        return new Response('Missing merchantOrderId', { status: 400 });
      }

      // Re-verify directly with PhonePe v2 status API before activating
      const token = await fetchPhonePeOAuthToken(cfg);
      const statusRes = await fetch(
        `${cfg.apiBaseUrl}/subscriptions/v2/${encodeURIComponent(merchantOrderId)}/status`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `O-Bearer ${token}`,
          },
        }
      );
      const statusJson = (await statusRes.json().catch(() => ({}))) as {
        state?: string;
        transactionId?: string;
        subscriptionId?: string;
      };

      const state = String(statusJson?.state ?? '').toUpperCase();
      if (state === 'ACTIVE' || state === 'COMPLETED') {
        await admin.rpc('activate_subscription_transaction_server', {
          p_merchant_order_id: merchantOrderId,
          p_phonepe_tx_id: String(statusJson.transactionId ?? merchantOrderId),
          p_phonepe_sub_id: statusJson.subscriptionId ?? null,
        });
      } else if (state === 'FAILED' || state === 'CANCELLED' || state === 'EXPIRED') {
        await admin
          .from('payment_transactions')
          .update({ status: state === 'CANCELLED' ? 'cancelled' : 'failed' })
          .eq('merchant_order_id', merchantOrderId);
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // ── Path B: Legacy v1 X-VERIFY Webhook (payment_orders) ──────────────────
    const merchantId = Deno.env.get('PHONEPE_MERCHANT_ID') ?? '';
    const saltKey = Deno.env.get('PHONEPE_SALT_KEY') ?? '';
    const saltIndex = Deno.env.get('PHONEPE_SALT_INDEX') ?? '1';
    const envMode =
      Deno.env.get('PHONEPE_ENV') === 'production' ? 'production' : 'sandbox';

    if (!merchantId || !saltKey) {
      return new Response('Gateway unconfigured', { status: 503 });
    }

    const base64Response = String(body?.response ?? '');
    if (!base64Response || !xVerifyHeader) {
      return new Response('Missing signature', { status: 400 });
    }

    const expectedVerify = `${await sha256Hex(base64Response + saltKey)}###${saltIndex}`;
    if (xVerifyHeader !== expectedVerify) {
      return new Response('Invalid webhook signature', { status: 401 });
    }

    const decoded = JSON.parse(atob(base64Response));
    const merchantTransactionId = String(
      decoded?.data?.merchantTransactionId ?? ''
    );
    if (!merchantTransactionId) {
      return new Response('Missing transaction ID', { status: 400 });
    }

    const statusPath = `/pg/v1/status/${merchantId}/${merchantTransactionId}`;
    const statusVerify = `${await sha256Hex(statusPath + saltKey)}###${saltIndex}`;
    const host =
      envMode === 'production'
        ? 'https://api.phonepe.com/apis/hermes'
        : 'https://api-preprod.phonepe.com/apis/pg-sandbox';

    const statusRes = await fetch(`${host}${statusPath}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-VERIFY': statusVerify,
        'X-MERCHANT-ID': merchantId,
      },
    });
    const statusJson = await statusRes.json();

    if (statusJson?.success && statusJson?.code === 'PAYMENT_SUCCESS') {
      const providerRef = String(statusJson?.data?.transactionId ?? '');
      await admin.rpc('activate_subscription_from_order', {
        p_gateway_order_id: merchantTransactionId,
        p_gateway_payment_id: providerRef,
      });
    } else if (
      statusJson?.code === 'PAYMENT_ERROR' ||
      statusJson?.code === 'PAYMENT_DECLINED'
    ) {
      await admin
        .from('payment_orders')
        .update({ status: 'failed' })
        .eq('gateway_order_id', merchantTransactionId);
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response('Webhook processing failed', { status: 500 });
  }
});
