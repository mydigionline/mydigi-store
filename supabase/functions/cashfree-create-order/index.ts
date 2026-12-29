import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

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

const validText = (v: unknown, max: number) =>
  typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!db || !appId || !secret) return json({ error: "Payment service is not configured." }, 503);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON request." }, 400); }

  const items = body?.items;
  const customer = body?.customer;
  if (!Array.isArray(items) || items.length < 1 || items.length > 30) {
    return json({ error: "Cart must contain between 1 and 30 items." }, 400);
  }
  if (!customer || !validText(customer.name, 100) ||
      !validText(customer.email, 254) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email) ||
      !validText(customer.phone, 20) ||
      !validText(customer.address, 500) ||
      !validText(customer.city, 100) ||
      !validText(customer.state, 100) ||
      !/^\d{6}$/.test(String(customer.postal_code ?? ""))) {
    return json({ error: "Please provide valid delivery and contact details." }, 400);
  }

  const normalised: { product_id: string; product_variant_id: string | null; quantity: number }[] = [];
  for (const item of items) {
    if (!item || typeof item.product_id !== "string" ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20 ||
        (item.product_variant_id !== null && item.product_variant_id !== undefined &&
         typeof item.product_variant_id !== "string")) {
      return json({ error: "One or more cart items are invalid." }, 400);
    }
    normalised.push({
      product_id: item.product_id,
      product_variant_id: item.product_variant_id || null,
      quantity: item.quantity,
    });
  }

  const ids = [...new Set(normalised.map((x) => x.product_id))];
  const { data: products, error: productError } = await db
    .from("products")
    .select("id,name,selling_price,offer_price,offer_enabled,is_published,stock_status,qikink_enabled")
    .in("id", ids);
  if (productError) {
    console.error("Product lookup failed", productError.message);
    return json({ error: "Could not validate the cart. Please try again." }, 500);
  }
  const productMap = new Map((products ?? []).map((p: any) => [p.id, p]));
  if (productMap.size !== ids.length) return json({ error: "A product in your cart is no longer available." }, 409);

  const variantIds = [...new Set(normalised.map((x) => x.product_variant_id).filter(Boolean))] as string[];
  let variantMap = new Map<string, any>();
  if (variantIds.length) {
    const { data: variants, error: variantError } = await db
      .from("product_variants")
      .select("id,product_id,variant_name,is_active")
      .in("id", variantIds);
    if (variantError) {
      console.error("Variant lookup failed", variantError.message);
      return json({ error: "Could not validate product options. Please try again." }, 500);
    }
    variantMap = new Map((variants ?? []).map((v: any) => [v.id, v]));
  }

  let subtotal = 0;
  const orderItems = [];
  for (const item of normalised) {
    const p: any = productMap.get(item.product_id);
    if (!p.is_published || p.stock_status === "out_of_stock") {
      return json({ error: `${p.name} is no longer available. Please update your cart.` }, 409);
    }
    if (item.product_variant_id) {
      const v = variantMap.get(item.product_variant_id);
      if (!v || !v.is_active || v.product_id !== p.id) {
        return json({ error: `The selected option for ${p.name} is no longer available.` }, 409);
      }
    }
    if (p.qikink_enabled === true) {
      if (!item.product_variant_id) {
        return json({ error: `Choose a Qikink colour/size option for ${p.name}.` }, 409);
      }
      const { data: mappedVariant, error: skuError } = await db
        .from("product_variants").select("qikink_sku")
        .eq("id", item.product_variant_id).maybeSingle();
      if (skuError || !mappedVariant?.qikink_sku) {
        return json({ error: `The selected Qikink option for ${p.name} is not mapped to a supplier SKU yet.` }, 409);
      }
    }
    const regular = Number(p.selling_price);
    const offer = Number(p.offer_price);
    const unitPrice = p.offer_enabled === true && Number.isFinite(offer) &&
      offer > 0 && offer < regular ? offer : regular;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return json({ error: "A product price is invalid. Please contact store support." }, 500);
    }
    subtotal += unitPrice * item.quantity;
    orderItems.push({
      product_id: p.id,
      product_variant_id: item.product_variant_id,
      product_name: p.name,
      quantity: item.quantity,
      unit_price: unitPrice,
    });
  }
  if (!Number.isFinite(subtotal) || subtotal <= 0 || subtotal > 500000) {
    return json({ error: "Cart total is outside the permitted payment range." }, 400);
  }

  const orderNumber = `MD${Date.now().toString(36).toUpperCase()}${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const cfOrderId = `MD_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
  const shippingAddress = {
    name: customer.name.trim(),
    email: customer.email.trim().toLowerCase(),
    phone: customer.phone.trim(),
    address: customer.address.trim(),
    city: customer.city.trim(),
    state: customer.state.trim(),
    postal_code: String(customer.postal_code),
    country: "IN",
  };

  const { data: order, error: orderError } = await db.from("orders").insert({
    order_number: orderNumber,
    status: "payment_pending",
    currency: "INR",
    subtotal,
    shipping_amount: 0,
    total_amount: subtotal,
    shipping_address: shippingAddress,
    payment_status: "pending",
    payment_provider: "cashfree",
    cf_order_id: cfOrderId,
    customer_name: shippingAddress.name,
    customer_email: shippingAddress.email,
    customer_phone: shippingAddress.phone,
  }).select("id,order_number").single();

  if (orderError || !order) {
    console.error("Order insert failed", orderError?.message);
    return json({ error: "Could not create your order. Please try again." }, 500);
  }

  const { error: linesError } = await db.from("order_items").insert(
    orderItems.map((x) => ({ ...x, order_id: order.id })),
  );
  if (linesError) {
    console.error("Order items insert failed", linesError.message);
    await db.from("orders").update({ status: "cancelled", payment_status: "failed" }).eq("id", order.id);
    return json({ error: "Could not save your order items. Please try again." }, 500);
  }

  const origin = req.headers.get("origin") || "https://mydigi-store.mydigibbsr.workers.dev";
  const returnUrl = `${origin}/?payment_return=1&order_id=${encodeURIComponent(cfOrderId)}`;
  const requestBody = {
    order_id: cfOrderId,
    order_amount: Number(subtotal.toFixed(2)),
    order_currency: "INR",
    customer_details: {
      customer_id: order.id,
      customer_name: shippingAddress.name,
      customer_email: shippingAddress.email,
      customer_phone: shippingAddress.phone.replace(/[^0-9+]/g, "").slice(-15),
    },
    order_meta: { return_url: returnUrl },
    order_note: `MYDIGI Store ${orderNumber}`,
  };

  try {
    const response = await fetch(`${cashfreeBase}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-version": "2023-08-01",
        "x-client-id": appId,
        "x-client-secret": secret,
        "x-request-id": crypto.randomUUID(),
      },
      body: JSON.stringify(requestBody),
    });
    const result = await response.json();
    if (!response.ok || !result.payment_session_id) {
      console.error("Cashfree create order failed", response.status, result);
      await db.from("orders").update({ status: "cancelled", payment_status: "failed" }).eq("id", order.id);
      return json({ error: "Cashfree could not start the payment. Please try again later." }, 502);
    }
    const { error: saveError } = await db.from("orders")
      .update({ cf_payment_session_id: result.payment_session_id })
      .eq("id", order.id);
    if (saveError) {
      console.error("Could not save payment session", saveError.message);
      return json({ error: "Payment session could not be saved. Please contact store support before retrying." }, 500);
    }
    return json({
      order_number: order.order_number,
      payment_session_id: result.payment_session_id,
      environment: cashfreeEnv,
    });
  } catch (error) {
    console.error("Cashfree request failed", error);
    await db.from("orders").update({ status: "cancelled", payment_status: "failed" }).eq("id", order.id);
    return json({ error: "Payment provider is temporarily unavailable." }, 502);
  }
});
