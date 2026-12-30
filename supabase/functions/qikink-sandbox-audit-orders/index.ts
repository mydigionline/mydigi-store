import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const TEST_SKUS = ["MRnHs-Bk-L", "MVnHs-Bk-M", "MRnHs-Nb-S"];
const MAX_PAGES = 10;

function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getOrders(value: any): any[] | null {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.orders)) return value.orders;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.result)) return value.result;
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);

  try {
    if (Deno.env.get("QIKINK_ENV") !== "sandbox") {
      return reply({ error: "Blocked: QIKINK_ENV must be sandbox. Live API access is not used." }, 403);
    }

    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!jwt) return reply({ error: "Admin sign-in required." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !anonKey) {
      return reply({ error: "Supabase user-auth credentials are not available to this function." }, 500);
    }

    const userDb = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: userData, error: userError } = await userDb.auth.getUser(jwt);
    if (userError || !userData.user) return reply({ error: "Valid admin session required." }, 401);

    const { data: adminRecord, error: adminError } = await userDb
      .from("admin_users").select("user_id").eq("user_id", userData.user.id).maybeSingle();
    if (adminError) {
      return reply({ error: "Could not verify admin permission.", details: adminError.message }, 500);
    }
    if (!adminRecord) return reply({ error: "This account is not authorised as a MYDIGI Store admin." }, 403);

    const clientId = Deno.env.get("QIKINK_CLIENT_ID");
    const clientSecret = Deno.env.get("QIKINK_CLIENT_SECRET");
    if (!clientId || !clientSecret) {
      return reply({ error: "Qikink Sandbox credentials are not configured." }, 500);
    }

    const tokenForm = new URLSearchParams();
    tokenForm.set("ClientId", clientId);
    tokenForm.set("client_secret", clientSecret);
    const tokenResponse = await fetch("https://sandbox.qikink.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenForm,
    });
    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenData.Accesstoken) {
      return reply({
        error: "Qikink Sandbox authentication failed.",
        http_status: tokenResponse.status,
        qikink_response: tokenData,
      }, 502);
    }

    const scanned: any[] = [];
    const pageErrors: any[] = [];
    let pagesRead = 0;
    let reachedEnd = false;
    for (let pageNo = 1; pageNo <= MAX_PAGES; pageNo++) {
      const url = new URL("https://sandbox.qikink.com/api/order");
      url.searchParams.set("page_no", String(pageNo));
      const response = await fetch(url, {
        method: "GET",
        headers: { "ClientId": clientId, "Accesstoken": tokenData.Accesstoken, "Accept": "application/json" },
      });
      const raw = await response.text();
      let body: any;
      try { body = JSON.parse(raw); } catch { body = { raw }; }
      if (!response.ok) {
        pageErrors.push({ page_no: pageNo, http_status: response.status, qikink_response: body });
        break;
      }
      const orders = getOrders(body);
      if (!orders) {
        pageErrors.push({ page_no: pageNo, error: "Unexpected order-list response shape", qikink_response: body });
        break;
      }
      pagesRead++;
      if (orders.length === 0) { reachedEnd = true; break; }
      scanned.push(...orders);
    }

    const matches = scanned.filter((order) => {
      const serialized = JSON.stringify(order);
      return TEST_SKUS.some((sku) => serialized.includes(sku)) ||
        /"order_number"\s*:\s*"MD[A-Z0-9]{5}0[1-3]"/i.test(serialized);
    });

    return reply({
      success: pageErrors.length === 0 && reachedEnd,
      truncated: !reachedEnd && pageErrors.length === 0,
      mode: "SANDBOX_READ_ONLY",
      pages_read: pagesRead,
      orders_scanned: scanned.length,
      matching_orders: matches,
      test_skus_checked: TEST_SKUS,
      page_errors: pageErrors,
      note: "This function only calls Qikink GET /api/order. It never creates, edits, or cancels orders. A no-match result covers only the pages read (maximum 10).",
    }, pageErrors.length ? 502 : 200);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Unexpected Sandbox audit error." }, 500);
  }
});
