// Supabase Edge Function: payu-init
// Generates a server-signed PayU Hosted Checkout payload using the authoritative
// order amount stored in public.orders (never trusts client-submitted amounts).
//
// Required Supabase Secrets:
//   PAYU_KEY                  (e.g. E1bPO6)
//   PAYU_SALT                 (from PayU Dashboard -> API Keys -> Salt)
//   PAYU_ENV                  ('live' or 'test', defaults to 'live')
//   SITE_URL                  (defaults to 'https://www.mkartvizag.in')
//   SUPABASE_URL              (auto-injected by Supabase)
//   SUPABASE_SERVICE_ROLE_KEY (auto-injected by Supabase)

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_RETURN_HOSTS = new Set([
  'www.mkartvizag.in',
  'mkartvizag.in',
  'localhost',
  '127.0.0.1',
]);

async function sha512Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-512', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeText(val: unknown, fallback = ''): string {
  const cleaned = String(val ?? '')
    .replace(/[|\r\n<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function resolveSafeReturnUrl(rawUrl: unknown, fallbackOrigin: string): string {
  const fallback = `${fallbackOrigin.replace(/\/+$/, '')}/`;
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  try {
    const parsed = new URL(rawUrl);
    if (!ALLOWED_RETURN_HOSTS.has(parsed.hostname.toLowerCase())) {
      return fallback;
    }
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return fallback;
    }
    return `${parsed.origin}${parsed.pathname || '/'}`;
  } catch {
    return fallback;
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const payuKey = (Deno.env.get('PAYU_KEY') || '').trim();
    const payuSalt = (Deno.env.get('PAYU_SALT') || '').trim();
    const payuEnv = (Deno.env.get('PAYU_ENV') || 'live').trim().toLowerCase();
    const siteUrl = (Deno.env.get('SITE_URL') || 'https://www.mkartvizag.in').trim().replace(/\/+$/, '');
    const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
    const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();

    if (!payuKey || !payuSalt) {
      return jsonResponse({ error: 'PayU server credentials (PAYU_KEY / PAYU_SALT) are not configured.' }, 500);
    }
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Supabase service credentials missing in Edge Function environment.' }, 500);
    }

    const body = await req.json().catch(() => ({}));
    const orderId = sanitizeText(body?.order_id);
    if (!orderId) {
      return jsonResponse({ error: 'order_id is required' }, 400);
    }

    const orderRes = await fetch(
      `${supabaseUrl}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}&select=order_id,customer_name,phone,delivery_type,payment_method,payment_status,total_amount&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );

    if (!orderRes.ok) {
      return jsonResponse({ error: `Failed to fetch order (${orderRes.status})` }, 502);
    }

    const rows = await orderRes.json();
    const order = Array.isArray(rows) ? rows[0] : null;
    if (!order) {
      return jsonResponse({ error: 'Order not found. Please try placing the order again.' }, 404);
    }

    if (String(order.payment_status || '').toLowerCase().startsWith('paid')) {
      return jsonResponse({ error: 'This order is already paid.' }, 409);
    }

    const amountNum = Number(order.total_amount || 0);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return jsonResponse({ error: 'Invalid order total amount.' }, 400);
    }

    const amount = amountNum.toFixed(2);
    const cleanId = order.order_id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18) || 'MKORD';
    const attemptSuffix = Date.now().toString(36).slice(-5);
    const txnid = `${cleanId}-${attemptSuffix}`.slice(0, 25);

    const firstname = sanitizeText(order.customer_name, 'MKart Customer').slice(0, 60);
    const cleanPhone = String(order.phone || '').replace(/\D/g, '').slice(-10);
    const rawEmail = sanitizeText(body?.email);
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
      ? rawEmail.slice(0, 80)
      : `orders+${cleanPhone || 'guest'}@mkartvizag.in`;

    const productinfo = `MKart Order ${order.order_id}`.slice(0, 100);
    const returnUrl = resolveSafeReturnUrl(body?.return_url, siteUrl);

    const udf1 = order.order_id;
    const udf2 = returnUrl;
    const udf3 = '';
    const udf4 = '';
    const udf5 = '';

    // PayU India SHA-512 request hash formula:
    // sha512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||SALT)
    const hashInput = [
      payuKey,
      txnid,
      amount,
      productinfo,
      firstname,
      email,
      udf1,
      udf2,
      udf3,
      udf4,
      udf5,
      '',
      '',
      '',
      '',
      '',
      payuSalt,
    ].join('|');

    const hash = await sha512Hex(hashInput);
    const callbackUrl = `${supabaseUrl}/functions/v1/payu-callback`;
    const actionUrl = payuEnv === 'test'
      ? 'https://test.payu.in/_payment'
      : 'https://secure.payu.in/_payment';

    return jsonResponse({
      actionUrl,
      params: {
        key: payuKey,
        txnid,
        amount,
        productinfo,
        firstname,
        email,
        phone: cleanPhone,
        surl: callbackUrl,
        furl: callbackUrl,
        udf1,
        udf2,
        udf3,
        udf4,
        udf5,
        hash,
      },
    });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected server error' }, 500);
  }
});
