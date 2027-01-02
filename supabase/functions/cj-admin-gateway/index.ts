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

    if (action === "import-lunchbox-draft") {
      const productId = String(body.productId ?? "").trim();
      const expectedPid = "D8DBD543-086C-4501-B72C-2CC5312EC8BA";
      const expectedSku = "CJJJJTJT34769";
      if (productId !== expectedPid) return json({ success: false, message: "Import is restricted to the selected CJ lunch box." }, 400);

      const detailResponse = await fetch(`${supabaseUrl}/functions/v1/cj-product-details`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-cj-function-secret": functionSecret },
        body: JSON.stringify({ productId }),
      });
      const detail = await detailResponse.json().catch(() => ({}));
      if (!detailResponse.ok || detail.success !== true || !detail.product) return json({ success: false, message: detail.message ?? "CJ full product details unavailable." }, 502);

      const p = detail.product as Record<string, any>;
      const variants = Array.isArray(p.variants) ? p.variants : [];
      const match = variants.find((v: Record<string, any>) => String(v.variantSku ?? "") === expectedSku && Math.abs(Number(v.variantSellPrice) - 1.22) < 0.005);
      if (!match) return json({ success: false, message: "CJ did not confirm the exact CJJJJTJT34769 variant at $1.22. Nothing was imported." }, 409);
      const gallery = Array.isArray(p.productImageList) ? p.productImageList.filter((u: unknown) => typeof u === "string" && /^https?:\/\//i.test(u)).slice(0, 12) : [];
      if (!gallery.length) return json({ success: false, message: "CJ did not return usable product images. Nothing was imported." }, 409);

      const slug = "portable-foldable-silicone-lunch-box";
      const existing = await adminClient.from("products").select("id").eq("slug", slug).maybeSingle();
      if (existing.error) throw new Error("Could not check for an existing MYDIGI product.");
      if (existing.data) return json({ success: false, message: "This lunch box draft already exists. No duplicate was created." }, 409);

      const productInsert = await adminClient.from("products").insert({
        name: String(p.productNameEn || p.nameen || "Portable Foldable Silicone Lunch Box").trim(), slug,
        description: String(p.description || "Portable foldable silicone lunch box. International product supplied through CJdropshipping."),
        image_url: gallery[0], gallery_urls: gallery, selling_price: 0, is_published: false,
        stock_status: "out_of_stock", product_type: "international", product_format: "physical",
        show_variant_selector: true, qikink_enabled: false,
      }).select("id").single();
      if (productInsert.error || !productInsert.data?.id) {
        console.error("CJ draft product insert failed", { message: productInsert.error?.message ?? "No ID returned" });
        throw new Error("Could not create the unpublished MYDIGI draft.");
      }
      const dbProductId = productInsert.data.id;
      const supplierInsert = await adminClient.from("supplier_products").insert({
        supplier_id: "a5100fcd-444f-47fd-ad40-722364efda77", product_id: dbProductId,
        supplier_sku: expectedSku, supplier_cost: 1.22, supplier_stock: 0,
        supplier_product_url: "https://www.cjdropshipping.com/product/portable-foldable-silicone-lunch-box-p-" + productId.toLowerCase(),
        last_synced_at: new Date().toISOString(),
      });
      if (supplierInsert.error) {
        await adminClient.from("products").delete().eq("id", dbProductId);
        console.error("CJ supplier mapping insert failed", { message: supplierInsert.error.message });
        throw new Error("Draft rollback completed because the CJ supplier mapping could not be saved.");
      }
      const variantInsert = await adminClient.from("product_variants").insert({
        product_id: dbProductId, variant_name: String(match.variantNameEn || match.variantName || match.variantKey || "Lowest-price variant"),
        supplier_variant_id: match.vid ? String(match.vid) : null, supplier_sku: expectedSku, supplier_cost: 1.22,
        image_url: match.variantImage || gallery[0], is_active: true,
      });
      if (variantInsert.error) {
        await adminClient.from("supplier_products").delete().eq("product_id", dbProductId);
        await adminClient.from("products").delete().eq("id", dbProductId);
        console.error("CJ variant insert failed", { message: variantInsert.error.message });
        throw new Error("Draft rollback completed because the CJ variant could not be saved.");
      }
      return json({ success: true, imported: true, productId: dbProductId, sku: expectedSku, supplierCostUsd: 1.22, published: false, stockVerified: false,
        message: "Imported as an unpublished draft. Selling price and live stock remain unset pending verification." });
    }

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
