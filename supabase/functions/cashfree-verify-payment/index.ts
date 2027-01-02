import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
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

async function reconcile(orderId: string) {
  const { data: order, error } = await db!.from("orders")
    .select("id,order_number,total_amount,payment_status,status")
    .eq("cf_order_id", orderId).maybeSingle();
  if (error || !order) throw new Error("Order not found.");

  const response = await fetch(`${cashfreeBase}/orders/${encodeURIComponent(orderId)}/payments`, {
    headers: {
      "x-api-version": "2023-08-01",
      "x-client-id": appId,
      "x-client-secret": secret,
    },
  });
  const payments = await response.json();
  if (!response.ok || !Array.isArray(payments)) {
    console.error("Cashfree payment lookup failed", response.status, payments);
    throw new Error("Payment status is temporarily unavailable.");
  }
  const successful = payments.find((p: any) =>
    p.payment_status === "SUCCESS" &&
    Number(p.payment_amount) === Number(order.total_amount)
  );
  if (successful) {
    const { error: updateError } = await db!.from("orders").update({
      payment_status: "paid",
      status: "paid",
      cf_payment_id: String(successful.cf_payment_id ?? ""),
    }).eq("id", order.id).neq("payment_status", "paid");
    if (updateError) throw updateError;
    return { payment_status: "paid", order_number: order.order_number, cashfree_status: "SUCCESS" };
  }

  const latest = payments[0];
  const state = latest?.payment_status || "PENDING";
  if (["FAILED", "USER_DROPPED", "CANCELLED", "EXPIRED"].includes(state)) {
    const { error: updateError } = await db!.from("orders").update({
      payment_status: "failed",
      status: "cancelled",
    }).eq("id", order.id).neq("payment_status", "paid");
    if (updateError) throw updateError;
  }
  return {
    payment_status: state === "SUCCESS" ? "pending" : "unpaid",
    order_number: order.order_number,
    cashfree_status: state,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!db || !appId || !secret) return json({ error: "Payment service is not configured." }, 503);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON request." }, 400); }
  const orderId = body?.order_id;
  if (typeof orderId !== "string" || !/^MD_[A-Fa-f0-9]{24}$/.test(orderId)) {
    return json({ error: "Invalid order reference." }, 400);
  }
  try {
    return json(await reconcile(orderId));
  } catch (error) {
    console.error("Payment verification failed", error);
    return json({ error: error instanceof Error ? error.message : "Payment verification failed." }, 400);
  }
});
