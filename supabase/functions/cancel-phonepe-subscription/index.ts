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

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: sub } = await admin
      .from('user_subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('expires_at', { ascending: false })
      .limit(1)
      .single();

    if (!sub) {
      return jsonResponse(
        { error: 'No active paid subscription found to cancel.' },
        404
      );
    }

    const cfg = getPhonePeV2Config();
    if (!cfg.configured) {
      return jsonResponse(
        {
          code: 'MERCHANT_NOT_ONBOARDED',
          error:
            'PhonePe merchant credentials are not configured yet. Live AutoPay mandate cancellation is enabled after merchant onboarding.',
        },
        503
      );
    }

    const merchantSubId = sub.merchant_subscription_id;
    if (merchantSubId) {
      const accessToken = await fetchPhonePeOAuthToken(cfg);
      const cancelRes = await fetch(
        `${cfg.apiBaseUrl}/subscriptions/v2/${encodeURIComponent(merchantSubId)}/cancel`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `O-Bearer ${accessToken}`,
          },
        }
      );

      if (!cancelRes.ok) {
        const cancelJson = (await cancelRes.json().catch(() => ({}))) as {
          message?: string;
        };
        return jsonResponse(
          {
            error:
              cancelJson?.message ||
              `PhonePe subscription cancellation failed (HTTP ${cancelRes.status}).`,
          },
          502
        );
      }
    }

    await admin
      .from('user_subscriptions')
      .update({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
      })
      .eq('id', sub.id);

    return jsonResponse({
      cancelled: true,
      accessValidUntil: sub.expires_at,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Cancellation failed.' },
      500
    );
  }
});
