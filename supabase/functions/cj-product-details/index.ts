Deno.serve(async (req: Request) => {
  const respond = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return respond({ success: false, message: "POST required" }, 405);
  try {
    const secret = Deno.env.get("CJ_FUNCTION_SECRET");
    if (!secret || req.headers.get("x-cj-function-secret") !== secret) return respond({ success: false, message: "Unauthorized" }, 401);
    const body = await req.json().catch(() => ({}));
    const productId = String(body.productId ?? "").trim();
    if (!productId || productId.length > 64 || !/^[A-Za-z0-9-]+$/.test(productId)) return respond({ success: false, message: "A valid CJ product ID is required" }, 400);
    const supabaseUrl = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) throw new Error("Supabase configuration missing");
    const { createClient } = await import("npm:@supabase/supabase-js@2.121.0");
    const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const { data: credentials, error } = await supabase.from("cj_credentials").select("access_token").eq("id", 1).single();
    if (error || !credentials?.access_token) throw new Error("CJ access token unavailable");
    const response = await fetch("https://developers.cjdropshipping.com/api2.0/v1/product/productDetail/query", {
      method: "POST", headers: { "CJ-Access-Token": credentials.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ id: productId }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.code !== 200 || result.result !== true || !result.data) {
      console.error("CJ full product detail error", { status: response.status, code: result.code ?? null, requestId: result.requestId ?? null });
      return respond({ success: false, message: "CJ full product detail request failed", cjCode: result.code ?? null, requestId: result.requestId ?? null }, 502);
    }
    const raw = result.data;
    const source = Array.isArray(raw.stanProducts) ? raw.stanProducts : Array.isArray(raw.variants) ? raw.variants : [];
    const variants = source.map((v: Record<string, unknown>) => ({
      ...v, vid: v.id ?? v.vid ?? v.variantId ?? null, variantSku: v.sku ?? v.variantSku ?? v.productSku ?? "",
      variantSellPrice: v.sellprice ?? v.variantSellPrice ?? v.sellPrice ?? v.price ?? null,
      variantNameEn: v.nameen ?? v.variantNameEn ?? v.variantName ?? "", variantImage: v.img ?? v.variantImage ?? v.image ?? "",
    }));
    const images: string[] = [];
    const addImage = (value: unknown) => {
      if (typeof value !== "string") return;
      for (const item of value.split(",")) { const url = item.trim(); if (/^https?:\/\//i.test(url) && !images.includes(url)) images.push(url); }
    };
    addImage(raw.bigimg); addImage(raw.img);
    if (Array.isArray(raw.newImgList)) raw.newImgList.forEach(addImage);
    variants.forEach((v: Record<string, unknown>) => addImage(v.variantImage));
    return respond({ success: true, product: {
      ...raw, productNameEn: raw.nameen ?? raw.nameEn ?? raw.name ?? "", productImage: raw.bigimg ?? images[0] ?? "",
      productImageList: images, description: raw.description ?? "", variants,
    }, message: "Full CJ product details retrieved, including normalized variants. Nothing imported or published." });
  } catch (error) {
    console.error("CJ product details error:", error);
    return respond({ success: false, message: "Product details retrieval failed. Check function logs." }, 500);
  }
});