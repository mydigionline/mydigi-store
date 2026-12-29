import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://mydigi-store.mydigibbsr.workers.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const env = (key: string) => Deno.env.get(key) ?? "";

const url = env("SUPABASE_URL");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
const clientId = env("QIKINK_CLIENT_ID");
const clientSecret = env("QIKINK_CLIENT_SECRET");
const sandbox = env("QIKINK_ENV").toLowerCase() !== "live";
const base = sandbox ? "https://sandbox.qikink.com" : "https://api.qikink.com";
const db = url && serviceKey
  ? createClient(url, serviceKey, { auth: { persistSession: false } })
  : null;

async function qikinkRequest(path: string, init: RequestInit, token?: string) {
  const headers = new Headers(init.headers || {});
  headers.set("Content-Type", "application/json");
  if (token) {
    headers.set("ClientId", clientId);
    headers.set("Accesstoken", token);
  }
  const response = await fetch(base + path, { ...init, headers, signal: AbortSignal.timeout(20000) });
  const raw = await response.text();
  let data: any;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 500) }; }
  if (!response.ok || data?.error || data?.success === false ||
      (Number(data?.status_code) >= 400)) {
    throw new Error(String(data?.message || data?.error || raw || `Qikink HTTP ${response.status}`).slice(0, 500));
  }
  return data;
}

async function getToken() {
  const data = await qikinkRequest("/api/token", {
    method: "POST",
    body: JSON.stringify({ ClientId: clientId, client_secret: clientSecret }),
  });
  const token = data?.Accesstoken || data?.access_token;
  if (typeof token !== "string" || !token) throw new Error("Qikink did not return an access token.");
  return token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!db || !clientId || !clientSecret) return json({ error: "Qikink is not configured." }, 503);

  const auth = req.headers.get("Authorization") || "";
  const jwt = auth.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Admin sign-in required." }, 401);
  const { data: userData, error: userError } = await db.auth.getUser(jwt);
  if (userError || !userData.user) return json({ error: "Invalid admin session." }, 401);
  // The service-role client has no caller identity; check the signed-in user explicitly.
  const { data: membership, error: membershipError } = await db.from("admin_users")
    .select("user_id").eq("user_id", userData.user.id).maybeSingle();
  if (membershipError || !membership) return json({ error: "This account is not a store admin." }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON." }, 400); }
  if (body?.action === "list_paid") {
    const { data: paidOrders, error: listError } = await db.from("orders")
      .select("id,order_number,created_at,total_amount,qikink_status,qikink_order_id,customer_name")
      .eq("payment_status", "paid").order("created_at", { ascending: false }).limit(50);
    if (listError) return json({ error: "Could not load paid orders." }, 500);
    return json({ orders: paidOrders || [], environment: sandbox ? "sandbox" : "live" });
  }
  const orderId = body?.order_id;
  if (typeof orderId !== "string") return json({ error: "Order ID is required." }, 400);

  const { data: order, error: orderError } = await db.from("orders")
    .select("id,order_number,status,payment_status,shipping_address,total_amount,qikink_status,qikink_order_id")
    .eq("id", orderId).maybeSingle();
  if (orderError || !order) return json({ error: "Order not found." }, 404);
  if (order.payment_status !== "paid") return json({ error: "Only verified paid orders can be sent to Qikink." }, 409);
  if (order.qikink_status === "submitted") {
    return json({ success: true, qikink_order_id: order.qikink_order_id, already_submitted: true });
  }
  if (order.qikink_status !== "not_submitted") {
    return json({ error: "This order is already being processed or needs manual review. Do not submit it again." }, 409);
  }

  const { data: lines, error: linesError } = await db.from("order_items")
    .select("id,product_name,quantity,unit_price,product_variant_id,product_variants(qikink_sku,variant_name),products(qikink_enabled)")
    .eq("order_id", order.id);
  if (linesError || !lines?.length) return json({ error: "Order items could not be loaded." }, 500);
  const qikinkLines = lines.filter((line: any) => line.products?.qikink_enabled === true);
  if (!qikinkLines.length) return json({ error: "This order has no products marked for Qikink fulfilment." }, 409);
  const unmapped = qikinkLines.filter((line: any) => !line.product_variants?.qikink_sku);
  if (unmapped.length) {
    return json({ error: "Map a Qikink SKU for every Qikink product variant before dispatch.", unmapped: unmapped.map((x: any) => x.product_name) }, 409);
  }

  const address = order.shipping_address || {};
  if (!address.address || !address.city || !address.state || !/^\d{6}$/.test(String(address.postal_code || ""))) {
    return json({ error: "The order has incomplete India shipping details." }, 409);
  }
  const phone = String(address.phone || "").replace(/\D/g, "").slice(-10);
  if (phone.length !== 10) return json({ error: "The order has an invalid mobile number." }, 409);

  // Reserve before making the external call. Ambiguous failures are never auto-retried:
  // Qikink may have accepted the order even if our connection timed out.
  const qikinkTotal = qikinkLines.reduce((sum: number, line: any) => sum + Number(line.unit_price) * Number(line.quantity), 0);\n  const qikinkOrderNumber = ("MD" + order.id.replace(/-/g, "").slice(-13)).slice(0, 15);
  const { data: claimed, error: claimError } = await db.from("orders")
    .update({ qikink_status: "dispatching", qikink_order_number: qikinkOrderNumber })
    .eq("id", order.id).eq("qikink_status", "not_submitted")
    .select("id").maybeSingle();
  if (claimError || !claimed) return json({ error: "Order dispatch was claimed by another request. Refresh before continuing." }, 409);

  try {
    const token = await getToken();
    const firstName = String(address.name || "Customer").trim().split(/\s+/)[0];
    const lastName = String(address.name || "").trim().split(/\s+/).slice(1).join(" ");
    const payload = {
      order_number: qikinkOrderNumber,
      qikink_shipping: "1",
      gateway: "Prepaid",
      total_order_value: String(Number(order.total_amount).toFixed(2)),
      line_items: lines.map((line: any) => ({
        search_from_my_products: 1,
        sku: line.product_variants.qikink_sku,
        quantity: String(line.quantity),
        price: String(Number(line.unit_price).toFixed(2)),
      })),
      shipping_address: {
        first_name: firstName,
        last_name: lastName,
        address1: String(address.address),
        address2: "",
        phone,
        email: String(address.email || ""),
        city: String(address.city),
        zip: String(address.postal_code),
        province: String(address.state),
        country_code: "IN",
      },
    };
    const result = await qikinkRequest("/api/order/create", {
      method: "POST", body: JSON.stringify(payload),
    }, token);
    const externalId = result?.order_id ?? result?.id ?? null;
    const { error: saveError } = await db.from("orders").update({
      qikink_status: "submitted",
      qikink_order_id: externalId === null ? null : String(externalId),
      qikink_response: result,
      qikink_submitted_at: new Date().toISOString(),
      status: "processing",
    }).eq("id", order.id);
    if (saveError) throw new Error("Qikink accepted the order, but MYDIGI could not save its reference. Check Qikink dashboard before any retry.");
    return json({ success: true, qikink_order_id: externalId, qikink_order_number: qikinkOrderNumber, environment: sandbox ? "sandbox" : "live" });
  } catch (error) {
    console.error("Qikink submission needs reconciliation", error);
    await db.from("orders").update({
      qikink_status: "needs_review",
      qikink_response: { error: error instanceof Error ? error.message : "Unknown Qikink error" },
    }).eq("id", order.id);
    return json({ error: "Qikink submission could not be confirmed. The order was marked for manual review to prevent duplicate printing. Check the Qikink dashboard before taking action." }, 502);
  }
});
