export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export interface PhonePeV2Config {
  configured: boolean;
  environment: 'sandbox' | 'production';
  merchantId: string;
  clientId: string;
  clientSecret: string;
  clientVersion: string;
  oauthUrl: string;
  apiBaseUrl: string;
  missingFields: string[];
}

export function getPhonePeV2Config(): PhonePeV2Config {
  const environment =
    Deno.env.get('PHONEPE_ENV') === 'production' ? 'production' : 'sandbox';
  const merchantId = Deno.env.get('PHONEPE_MERCHANT_ID')?.trim() ?? '';
  const clientId = Deno.env.get('PHONEPE_CLIENT_ID')?.trim() ?? '';
  const clientSecret = Deno.env.get('PHONEPE_CLIENT_SECRET')?.trim() ?? '';
  const clientVersion = Deno.env.get('PHONEPE_CLIENT_VERSION')?.trim() || '1';

  const missingFields: string[] = [];
  if (!merchantId) missingFields.push('PHONEPE_MERCHANT_ID');
  if (!clientId) missingFields.push('PHONEPE_CLIENT_ID');
  if (!clientSecret) missingFields.push('PHONEPE_CLIENT_SECRET');

  const oauthUrl =
    environment === 'production'
      ? 'https://api.phonepe.com/apis/identity-manager/v1/oauth/token'
      : 'https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token';

  const apiBaseUrl =
    environment === 'production'
      ? 'https://api.phonepe.com/apis/pg'
      : 'https://api-preprod.phonepe.com/apis/pg-sandbox';

  return {
    configured: missingFields.length === 0,
    environment,
    merchantId,
    clientId,
    clientSecret,
    clientVersion,
    oauthUrl,
    apiBaseUrl,
    missingFields,
  };
}

export async function fetchPhonePeOAuthToken(
  cfg: PhonePeV2Config
): Promise<string> {
  const form = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    client_version: cfg.clientVersion,
    grant_type: 'client_credentials',
  });

  const res = await fetch(cfg.oauthUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    message?: string;
  };

  if (!res.ok || !data?.access_token) {
    throw new Error(
      data?.message || `PhonePe OAuth token request failed (HTTP ${res.status}).`
    );
  }
  return data.access_token;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
