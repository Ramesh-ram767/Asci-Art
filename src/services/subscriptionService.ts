import { requireSupabaseClient, supabase } from '../lib/supabaseClient';
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  type PaymentTransactionRecord,
  type SubscriptionPlanId,
  type SubscriptionPlanRecord,
  type UserSubscriptionSummary,
} from '../types/subscription';

export class SubscriptionApiError extends Error {
  readonly code?: string;
  readonly status?: number;
  readonly missingSecrets?: string[];

  constructor(
    message: string,
    code?: string,
    status?: number,
    missingSecrets?: string[]
  ) {
    super(message);
    this.name = 'SubscriptionApiError';
    this.code = code;
    this.status = status;
    this.missingSecrets = missingSecrets;
  }
}

async function getAccessToken() {
  const client = requireSupabaseClient();
  const { data: sData, error: sErr } = await client.auth.getSession();
  if (sErr || !sData.session) {
    throw new SubscriptionApiError('Please sign in to manage your subscription.', 'AUTH_REQUIRED', 401);
  }
  const { data: uData, error: uErr } = await client.auth.getUser(
    sData.session.access_token
  );
  if (uErr || !uData.user) {
    throw new SubscriptionApiError('Unable to verify authenticated session.', 'AUTH_REQUIRED', 401);
  }
  return { user: uData.user, accessToken: sData.session.access_token };
}

async function invokeSubscriptionFn<T>(
  fnName: string,
  body: Record<string, unknown>
): Promise<T> {
  const { accessToken } = await getAccessToken();
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
  const publishableKey =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

  if (!supabaseUrl || !publishableKey) {
    throw new SubscriptionApiError('Supabase environment variables missing.', 'ENV_MISSING');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/${fnName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SubscriptionApiError('Request timed out. Please try again.', 'CLIENT_TIMEOUT', 504);
    }
    throw new SubscriptionApiError(
      `Edge Function "${fnName}" is not deployed yet or unreachable. Deploy supabase/functions/${fnName} when onboarding PhonePe.`,
      'FUNCTION_NOT_DEPLOYED',
      503
    );
  } finally {
    window.clearTimeout(timer);
  }

  const parsed = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = typeof parsed.code === 'string' ? parsed.code : undefined;
    const msg =
      typeof parsed.error === 'string'
        ? parsed.error
        : `Subscription request failed (HTTP ${res.status}).`;
    const missing = Array.isArray(parsed.missingSecrets)
      ? (parsed.missingSecrets as string[])
      : undefined;
    throw new SubscriptionApiError(msg, code, res.status, missing);
  }

  return parsed as T;
}

export async function fetchSubscriptionPlans(): Promise<SubscriptionPlanRecord[]> {
  if (!supabase) return DEFAULT_SUBSCRIPTION_PLANS;

  const { data, error } = await supabase
    .from('subscription_plans')
    .select(
      'id, name, price_inr, monthly_image_limit, allow_reference_editing, allow_all_styles, priority_access, features, sort_order'
    )
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (error || !data || data.length === 0) {
    return DEFAULT_SUBSCRIPTION_PLANS;
  }

  return data.map((row) => ({
    id: row.id as SubscriptionPlanId,
    name: String(row.name),
    priceInr: Number(row.price_inr),
    monthlyImageLimit: Number(row.monthly_image_limit),
    allowReferenceEditing: Boolean(row.allow_reference_editing),
    allowAllStyles: Boolean(row.allow_all_styles),
    priorityAccess: Boolean(row.priority_access),
    features: Array.isArray(row.features)
      ? (row.features as string[])
      : [],
    sortOrder: Number(row.sort_order ?? 0),
  }));
}

export async function fetchMySubscriptionSummary(): Promise<UserSubscriptionSummary> {
  const client = requireSupabaseClient();
  await getAccessToken();

  const { data, error } = await client.rpc('get_my_subscription_summary');
  if (error) {
    throw new SubscriptionApiError(
      error.message || 'Unable to load subscription summary.'
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    planId: (row?.plan_id as SubscriptionPlanId) ?? 'free',
    planName: String(row?.plan_name ?? 'FREE PLAN'),
    priceInr: Number(row?.price_inr ?? 0),
    monthlyImageLimit: Number(row?.monthly_image_limit ?? 3),
    imagesGenerated: Number(row?.images_generated ?? 0),
    imagesRemaining: Number(row?.images_remaining ?? 3),
    allowReferenceEditing: Boolean(row?.allow_reference_editing ?? false),
    allowAllStyles: Boolean(row?.allow_all_styles ?? false),
    subscriptionStatus: String(row?.subscription_status ?? 'active'),
    startsAt: (row?.starts_at as string | null) ?? null,
    expiresAt: (row?.expires_at as string | null) ?? null,
    cancelledAt: (row?.cancelled_at as string | null) ?? null,
    periodYm: String(row?.period_ym ?? ''),
  };
}

export async function fetchPaymentTransactions(): Promise<
  PaymentTransactionRecord[]
> {
  const client = requireSupabaseClient();
  const { user } = await getAccessToken();

  const { data, error } = await client
    .from('payment_transactions')
    .select(
      'id, plan_id, merchant_order_id, phonepe_order_id, phonepe_transaction_id, amount_inr, currency, status, is_mock, verified_at, created_at'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(15);

  if (error) return [];

  return (data ?? []).map((r) => ({
    id: String(r.id),
    planId: r.plan_id as SubscriptionPlanId,
    merchantOrderId: String(r.merchant_order_id),
    phonepeOrderId: (r.phonepe_order_id as string | null) ?? null,
    phonepeTransactionId: (r.phonepe_transaction_id as string | null) ?? null,
    amountInr: Number(r.amount_inr),
    currency: String(r.currency ?? 'INR'),
    status: String(r.status),
    isMock: Boolean(r.is_mock),
    verifiedAt: (r.verified_at as string | null) ?? null,
    createdAt: String(r.created_at),
  }));
}

export async function createPhonePeSubscriptionOrder(
  planId: SubscriptionPlanId,
  options?: { mockMode?: boolean }
): Promise<{
  mode: string;
  merchantOrderId: string;
  planId: SubscriptionPlanId;
  amountInr: number;
  checkoutUrl: string | null;
  message?: string;
}> {
  return invokeSubscriptionFn('create-phonepe-order', {
    planId,
    mockMode: Boolean(options?.mockMode),
  });
}

export async function verifyPhonePePayment(
  merchantOrderId: string
): Promise<{
  status: string;
  activated: boolean;
  isMock?: boolean;
  message?: string;
}> {
  return invokeSubscriptionFn('verify-phonepe-payment', { merchantOrderId });
}

export async function cancelPhonePeSubscription(): Promise<{
  cancelled: boolean;
  accessValidUntil: string | null;
}> {
  return invokeSubscriptionFn('cancel-phonepe-subscription', {});
}
