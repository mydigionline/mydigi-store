import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const env = (name: string) => Deno.env.get(name) ?? "";
const supabaseUrl = env("SUPABASE_URL");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
const appId = env("CASHFREE_APP_ID");
const secret = env("CASHFREE_SECRET_KEY");
const cashfreeEnv = env("CASHFREE_ENV").toLowerCase() === "production" ? "production" : "sandbox";
const cashfreeBase = cashfreeEnv === "production"
  ? "https://api.cashfree.com/pg"
  : "https://sandbox.cashfree.com/pg";
const db = supabaseUrl && serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  : null;

function hexToBytes(hex: string) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function constantTimeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function validSignature(raw: string, timestamp: string, signature: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const signed = await crypto.subtle.sign(
    "HMAC", key, new TextEncoder().encode(timestamp + raw),
  );
  const expected = btoa(String.fromCharCode(...new Uint8Array(signed)));
  return expected === signature;
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!db || !appId || !secret) return json({ error: "Webhook is not configured." }, 503);

  const timestamp = req.headers.get("x-webhook-timestamp") || "";
  const signature = req.headers.get("x-webhook-signature") || "";
  if (!timestamp || !signature) return json({ error: "Missing signature." }, 401);
  const raw = await req.text();
  if (!await validSignature(raw, timestamp, signature)) {
    return json({ error: "Invalid signature." }, 401);
  }

  let event: any;
  try { event = JSON.parse(raw); } catch { return json({ error: "Invalid payload." }, 400); }
  const data = event?.data;
  const cfOrderId = data?.order?.order_id;
  const payment = data?.payment;
  if (typeof cfOrderId !== "string" || !payment) return json({ received: true });

  // Never trust the webhook amount/status alone: fetch the order's payments from
  // Cashfree and reconcile using the same authoritative verification endpoint.
  if (payment.payment_status === "SUCCESS") {
    const response = await fetch(
      `${cashfreeBase}/orders/${encodeURIComponent(cfOrderId)}/payments`,
      { headers: {
        "x-api-version": "2023-08-01",
        "x-client-id": appId,
        "x-client-secret": secret,
      } },
    );
    const payments = await response.json();
    if (!response.ok || !Array.isArray(payments)) {
      console.error("Webhook reconciliation lookup failed", response.status, payments);
      return json({ error: "Could not reconcile payment." }, 502);
    }
    const { data: order, error } = await db.from("orders")
      .select("id,total_amount,payment_status")
      .eq("cf_order_id", cfOrderId).maybeSingle();
    if (error || !order) return json({ error: "Order not found." }, 404);
    const paid = payments.find((p: any) =>
      p.payment_status === "SUCCESS" &&
      Number(p.payment_amount) === Number(order.total_amount)
    );
    if (!paid) return json({ received: true, reconciled: false });
    if (order.payment_status !== "paid") {
      const { error: updateError } = await db.from("orders").update({
        payment_status: "paid",
        status: "paid",
        cf_payment_id: String(paid.cf_payment_id ?? ""),
      }).eq("id", order.id).neq("payment_status", "paid");
      if (updateError) {
        console.error("Webhook order update failed", updateError.message);
        return json({ error: "Could not update order." }, 500);
      }
    }
  }
  return json({ received: true });
});
