// Supabase Edge Function: payu-callback
// Handles BOTH:
//   1. Browser POST redirects from PayU (surl / furl) -> verifies reverse SHA-512 hash,
//      updates public.orders, and redirects customer back to MKart Website (303 See Other).
//   2. Server-to-Server PayU Webhooks -> verifies reverse SHA-512 hash and updates public.orders.
//
// Deploy with --no-verify-jwt because PayU POSTs do not carry a Supabase JWT.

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

function resolveSafeReturnUrl(rawUrl: unknown, fallbackSiteUrl: string): string {
  const fallback = `${fallbackSiteUrl.replace(/\/+$/, '')}/`;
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

async function parseIncomingPayload(req: Request): Promise<{ fields: Record<string, string>; isJson: boolean }> {
  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const json = await req.json().catch(() => ({}));
    const fields: Record<string, string> = {};
    if (json && typeof json === 'object') {
      for (const [k, v] of Object.entries(json)) {
        fields[k] = v == null ? '' : String(v);
      }
    }
    return { fields, isJson: true };
  }

  if (contentType.includes('multipart/form-data')) {
    const fd = await req.formData();
    const fields: Record<string, string> = {};
    for (const [k, v] of fd.entries()) {
      fields[k] = typeof v === 'string' ? v : '';
    }
    return { fields, isJson: false };
  }

  const text = await req.text();
  const params = new URLSearchParams(text);
  const fields: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    fields[k] = v;
  }
  return { fields, isJson: false };
}

function redirectToSite(baseUrl: string, params: Record<string, string>): Response {
  const target = new URL(baseUrl);
  for (const [k, v] of Object.entries(params)) {
    if (v) target.searchParams.set(k, v);
  }
  return new Response(null, {
    status: 303,
    headers: { Location: target.toString() },
  });
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const isWebhookMode = url.searchParams.get('mode') === 'webhook';
  const siteUrl = (Deno.env.get('SITE_URL') || 'https://www.mkartvizag.in').trim().replace(/\/+$/, '');

  if (req.method === 'GET') {
    return redirectToSite(`${siteUrl}/`, {
      payu_status: url.searchParams.get('payu_status') || '',
      order_id: url.searchParams.get('order_id') || '',
    });
  }

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const payuKey = (Deno.env.get('PAYU_KEY') || '').trim();
  const payuSalt = (Deno.env.get('PAYU_SALT') || '').trim();
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();

  if (!payuKey || !payuSalt || !supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { fields, isJson } = await parseIncomingPayload(req);
  const isWebhook = isWebhookMode || isJson;

  const status = (fields.status || '').trim().toLowerCase();
  const key = (fields.key || '').trim();
  const txnid = (fields.txnid || '').trim();
  const amount = (fields.amount || '').trim();
  const productinfo = fields.productinfo || '';
  const firstname = fields.firstname || '';
  const email = fields.email || '';
  const udf1 = fields.udf1 || '';
  const udf2 = fields.udf2 || '';
  const udf3 = fields.udf3 || '';
  const udf4 = fields.udf4 || '';
  const udf5 = fields.udf5 || '';
  const receivedHash = (fields.hash || '').trim().toLowerCase();
  const additionalCharges = (fields.additionalCharges || '').trim();
  const mihpayid = (fields.mihpayid || '').trim();
  const bankRefNum = (fields.bank_ref_num || '').trim();
  const errMsg = (fields.error_Message || fields.field9 || '').trim();

  const orderId = udf1 || (txnid.includes('-') ? txnid.split('-')[0] : txnid);
  const returnUrl = resolveSafeReturnUrl(udf2, siteUrl);

  // PayU India Reverse SHA-512 verification formula:
  // With additionalCharges: additionalCharges|SALT|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key
  // Without:                  SALT|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key
  const baseReverseParts = [
    payuSalt,
    fields.status || '',
    '',
    '',
    '',
    '',
    '',
    udf5,
    udf4,
    udf3,
    udf2,
    udf1,
    email,
    firstname,
    productinfo,
    amount,
    txnid,
    key,
  ];
  const reverseInput = additionalCharges
    ? `${additionalCharges}|${baseReverseParts.join('|')}`
    : baseReverseParts.join('|');

  const expectedHash = (await sha512Hex(reverseInput)).toLowerCase();
  const hashValid = Boolean(receivedHash && expectedHash && receivedHash === expectedHash && key === payuKey);

  if (!hashValid || !orderId) {
    if (isWebhook) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid PayU signature' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return redirectToSite(returnUrl, {
      payu_status: 'failed',
      order_id: orderId,
      msg: 'Payment signature could not be verified.',
    });
  }

  // Fetch existing order so we verify amount & avoid overwriting an already-paid order
  const orderRes = await fetch(
    `${supabaseUrl}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}&select=order_id,total_amount,payment_status&limit=1`,
    {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    }
  );
  const rows = orderRes.ok ? await orderRes.json().catch(() => []) : [];
  const existingOrder = Array.isArray(rows) ? rows[0] : null;

  if (!existingOrder) {
    if (isWebhook) {
      return new Response(JSON.stringify({ ok: false, error: 'Order not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return redirectToSite(returnUrl, {
      payu_status: 'failed',
      order_id: orderId,
      msg: 'Order record not found.',
    });
  }

  const alreadyPaid = String(existingOrder.payment_status || '').toLowerCase().startsWith('paid');
  const paidAmountOk = Number(amount || 0) + 0.01 >= Number(existingOrder.total_amount || 0);
  const isSuccess = status === 'success' && paidAmountOk;
  const refValue = (bankRefNum || mihpayid || txnid).slice(0, 80);

  if (isSuccess) {
    await fetch(`${supabaseUrl}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        payment_method: 'PAYU',
        payment_status: 'Paid (PayU)',
        utr_ref: refValue,
      }),
    });
  } else if (!alreadyPaid) {
    await fetch(`${supabaseUrl}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        payment_status: 'Payment Declined / Failed',
        utr_ref: refValue,
      }),
    });
  }

  if (isWebhook) {
    return new Response(JSON.stringify({ ok: true, order_id: orderId, paid: isSuccess }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return redirectToSite(returnUrl, {
    payu_status: isSuccess ? 'success' : 'failed',
    order_id: orderId,
    msg: isSuccess ? 'Payment verified via PayU' : (errMsg || 'Payment was cancelled or declined.'),
  });
});
