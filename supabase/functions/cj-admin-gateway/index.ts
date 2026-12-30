import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const STORE_ORIGIN = "https://mydigi-store.mydigibbsr.workers.dev";
const FUNCTION_MAP: Record<string, { slug: string; payload: (body: Record<string, unknown>) => Record<string, unknown> }> = {
  search: {
    slug: "cj-catalogue-search",
    payload: (body) => ({ keyword: String(body.keyword ?? "").trim() }),
  },
  details: {
    slug: "cj-product-details",
    payload: (body) => ({ productId: String(body.productId ?? "").trim() }),
  },
  inventory: {
    slug: "cj-inventory-check",
    payload: (body) => ({ productId: String(body.productId ?? "").trim() }),
  },
};

const json = (data: unknown, status = 200, origin = STORE_ORIGIN) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && origin !== STORE_ORIGIN) {
    return new Response("Origin not allowed", { status: 403 });
  }
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": STORE_ORIGIN,
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
      },
    });
  }
  if (req.method !== "POST") return json({ success: false, message: "POST required" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const functionSecret = Deno.env.get("CJ_FUNCTION_SECRET");
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !functionSecret) {
      throw new Error("CJ admin gateway server configuration is incomplete");
    }

    const authorization = req.headers.get("Authorization") ?? "";
    const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return json({ success: false, message: "Sign in as an authorised admin" }, 401);

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(bearer);
    if (authError || !authData.user) {
      return json({ success: false, message: "Your admin session is invalid or expired" }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: admin, error: adminError } = await adminClient
      .from("admin_users")
      .select("user_id")
      .eq("user_id", authData.user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (adminError) throw new Error("Could not verify admin permissions");
    if (!admin) return json({ success: false, message: "This account is not authorised for CJ administration" }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const target = FUNCTION_MAP[action];
    if (!target) {
      return json({ success: false, message: "Unsupported CJ action" }, 400);
    }

    const payload = target.payload(body);
    if (action === "search") {
      const keyword = String(payload.keyword ?? "");
      if (!keyword || keyword.length > 100) {
        return json({ success: false, message: "Enter a keyword (maximum 100 characters)" }, 400);
      }
    } else {
      const productId = String(payload.productId ?? "");
      if (!productId || productId.length > 64 || !/^[A-Za-z0-9-]+$/.test(productId)) {
        return json({ success: false, message: "Enter a valid CJ product ID" }, 400);
      }
    }

    const upstream = await fetch(`${supabaseUrl}/functions/v1/${target.slug}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-cj-function-secret": functionSecret,
      },
      body: JSON.stringify(payload),
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok || result.success !== true) {
      console.error("CJ admin action failed", {
        action,
        status: upstream.status,
        cjCode: result.cjCode ?? null,
        requestId: result.requestId ?? null,
      });
      return json({
        success: false,
        message: result.message ?? "CJ request failed",
        cjCode: result.cjCode ?? null,
        requestId: result.requestId ?? null,
      }, upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502);
    }

    return json({ ...result, action });
  } catch (error) {
    console.error("CJ admin gateway error:", error);
    return json({ success: false, message: "CJ admin request failed. Check the function logs." }, 500);
  }
});
