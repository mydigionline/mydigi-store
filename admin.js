(() => {
  const $ = (s) => document.querySelector(s);
  const cfg = window.MYDIGI_STORE_CONFIG;
  const say = (selector, message, error=false) => {
    const el=$(selector); if(el){el.textContent=message;el.classList.toggle("error",!!error);}
  };
  if (!window.supabase || !cfg?.supabaseUrl || !cfg?.supabaseAnonKey) {
    say("#global-error","Supabase configuration is missing. Check config.js.",true); return;
  }
  const db = window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
  let products=[], categories=[];
  const money = n => "₹"+Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  const slugify = s => String(s||"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  const esc = s => String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  async function requireAdmin(session){
    if(!session){showLogin();return;}
    const {data,error}=await db.from("admin_users").select("user_id").eq("user_id",session.user.id).eq("is_active",true).maybeSingle();
    if(error) throw error;
    if(!data) { await db.auth.signOut(); showLogin(); say("#login-message","This account is not authorised as a MYDIGI Store admin.",true); return; }
    $("#login-panel").hidden=true;$("#admin-panel").hidden=false;$("#logout").hidden=false;$("#admin-email").textContent=session.user.email||"Signed in";
    await loadAll();
  }
  function showLogin(){ $("#login-panel").hidden=false;$("#admin-panel").hidden=true;$("#logout").hidden=true; }
  async function loadAll(){
    const [p,c,k]=await Promise.all([
      db.from("products").select("id,name,slug,description,image_url,selling_price,offer_price,offer_enabled,stock_status,product_type,is_published,category_id,created_at").order("created_at",{ascending:false}),
      db.from("categories").select("id,name,slug,is_active").order("name"),
      db.from("categories").select("id",{count:"exact",head:true})
    ]);
    if(p.error) throw p.error;if(c.error) throw c.error;
    products=p.data||[]; categories=c.data||[];
    $("#product-count").textContent=products.length;
    $("#published-count").textContent=products.filter(x=>x.is_published).length;
    $("#category-count").textContent=k.count??categories.length;
    renderCategories();renderProducts();
  }
  function renderCategories(){
    $("#category").innerHTML='<option value="">Uncategorised</option>'+categories.filter(c=>c.is_active).map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("");
    $("#category-items").innerHTML=categories.map(c=>`<span class="category-chip">${esc(c.name)}${c.is_active?"":" (inactive)"}<button type="button" data-toggle-category="${c.id}" data-active="${c.is_active}" aria-label="Toggle ${esc(c.name)}">${c.is_active?"×":"+"}</button></span>`).join("")||'<p class="empty">No categories yet.</p>';
  }
  function renderProducts(){
    const q=$("#filter").value.trim().toLowerCase();
    const rows=products.filter(p=>(p.name+" "+p.slug).toLowerCase().includes(q));
    $("#products-body").innerHTML=rows.length?rows.map(p=>`<tr>
      <td><strong>${esc(p.name)}</strong><small>${esc(p.slug)}</small></td>
      <td>${p.product_type==="domestic"?"Domestic":"International"}</td>
      <td>${money(p.selling_price)}</td><td>${p.offer_enabled&&Number(p.offer_price)>0&&Number(p.offer_price)<Number(p.selling_price)?money(p.offer_price):"—"}</td>
      <td><span class="status ${p.stock_status==="in_stock"?"live":""}">${p.stock_status==="in_stock"?"In Stock":"Out of Stock"}</span></td>
      <td><span class="status ${p.is_published?"live":""}">${p.is_published?"Published":"Draft"}</span></td>
      <td><div class="row-actions"><button data-edit="${p.id}">Edit</button><button data-delete="${p.id}">Delete</button></div></td>
    </tr>`).join(""):'<tr><td colspan="7" class="empty">No products found.</td></tr>';
  }
  function resetForm(){
    $("#product-form").reset();$("#product-id").value="";$("#offer-price").value="";
    $("#product-type").value="international";$("#offer-enabled").checked=false;$("#stock-status").value="in_stock";
    $("#form-title").textContent="Add product";$("#save-message").textContent="";
  }
  function fillForm(p){
    $("#product-id").value=p.id;$("#name").value=p.name;$("#slug").value=p.slug;
    $("#category").value=p.category_id||"";$("#product-type").value=p.product_type==="domestic"?"domestic":"international";
    $("#image-url").value=p.image_url||"";
    $("#description").value=p.description||"";$("#selling-price").value=p.selling_price;
    $("#offer-price").value=p.offer_price??"";$("#offer-enabled").checked=p.offer_enabled===true;
    $("#stock-status").value=p.stock_status||"in_stock";$("#published").checked=p.is_published;
    $("#form-title").textContent="Edit product";window.scrollTo({top:0,behavior:"smooth"});
  }
  $("#name").addEventListener("input",()=>{if(!$("#product-id").value)$("#slug").value=slugify($("#name").value);});
  $("#reset-form").addEventListener("click",resetForm);$("#filter").addEventListener("input",renderProducts);
  $("#product-form").addEventListener("submit",async e=>{
    e.preventDefault();say("#save-message","Saving…");
    const id=$("#product-id").value, sellingPrice=Number($("#selling-price").value);
    const offerInput=$("#offer-price").value.trim(), offerPrice=offerInput?Number(offerInput):null;
    const offerEnabled=$("#offer-enabled").checked;
    if(!Number.isFinite(sellingPrice)||sellingPrice<=0){say("#save-message","Enter a valid regular price.",true);return;}
    if(offerEnabled&&(!Number.isFinite(offerPrice)||offerPrice<=0||offerPrice>=sellingPrice)){
      say("#save-message","Enter an offer price greater than zero and below the regular price.",true);return;
    }
    const payload={
      name:$("#name").value.trim(),slug:slugify($("#slug").value),
      category_id:$("#category").value||null,product_type:$("#product-type").value,
      description:$("#description").value.trim()||null,
      image_url:$("#image-url").value.trim()||null,selling_price:sellingPrice,
      offer_price:offerPrice,offer_enabled:offerEnabled,stock_status:$("#stock-status").value,
      is_published:$("#published").checked
    };
    try{
      const r=id?await db.from("products").update(payload).eq("id",id):await db.from("products").insert(payload);
      if(r.error)throw r.error;
      resetForm();say("#save-message","Product saved.");await loadAll();
    }catch(err){say("#save-message",err.message||"Could not save product.",true);}
  });
  $("#products-body").addEventListener("click",async e=>{
    const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]");
    if(edit){const p=products.find(x=>x.id===edit.dataset.edit);if(p)fillForm(p);}
    if(del&&confirm("Delete this product? This cannot be undone.")){
      const {error}=await db.from("products").delete().eq("id",del.dataset.delete);
      if(error)say("#global-error",error.message,true);else await loadAll();
    }
  });
  $("#category-name").addEventListener("input",()=>{$("#category-slug").value=slugify($("#category-name").value);});
  $("#category-form").addEventListener("submit",async e=>{
    e.preventDefault();const {error}=await db.from("categories").insert({name:$("#category-name").value.trim(),slug:slugify($("#category-slug").value)});
    if(error)say("#global-error",error.message,true);else{$("#category-form").reset();await loadAll();}
  });
  $("#category-items").addEventListener("click",async e=>{
    const b=e.target.closest("[data-toggle-category]");if(!b)return;
    const {error}=await db.from("categories").update({is_active:b.dataset.active!=="true"}).eq("id",b.dataset.toggleCategory);
    if(error)say("#global-error",error.message,true);else await loadAll();
  });
  $("#login-form").addEventListener("submit",async e=>{
    e.preventDefault();say("#login-message","Signing in…");
    const {data,error}=await db.auth.signInWithPassword({email:$("#email").value.trim(),password:$("#password").value});
    if(error){say("#login-message",error.message,true);return;}
    try{await requireAdmin(data.session);}catch(err){say("#login-message",err.message||"Admin access check failed.",true);}
  });
  $("#logout").addEventListener("click",async()=>{await db.auth.signOut();showLogin();});


  const cjForm = $("#cj-search-form");
  const cjStatus = $("#cj-status");
  const cjResults = $("#cj-results");
  const cjDetailResults = $("#cj-detail-results");
  const CJ_LUNCHBOX_ID = "D8DBD543-086C-4501-B72C-2CC5312EC8BA";
  const CJ_LUNCHBOX_SKU = "CJJJJTJT34769";
  const showCjResponse = (data) => {
    cjDetailResults.textContent = JSON.stringify(data, null, 2);
    cjDetailResults.hidden = false;
  };
  cjForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const keyword = $("#cj-keyword").value.trim();
    if (!keyword) return;
    cjStatus.textContent = "Searching CJ catalogue…";
    cjResults.innerHTML = '<tr><td colspan="5" class="empty">Searching…</td></tr>';
    cjDetailResults.hidden = true;
    try {
      const { data, error } = await db.functions.invoke("cj-admin-gateway", {
        body: { action: "search", keyword }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || "CJ catalogue search failed");
      const items = data.products || [];
      cjResults.innerHTML = items.length ? items.map(item => `<tr>
        <td><strong>${esc(item.name || "Unnamed CJ product")}</strong><small>${esc(item.cj_product_id || "")}</small></td>
        <td>${esc(item.sku || "—")}</td>
        <td>${esc(item.price_usd ?? "—")}</td>
        <td>${esc(item.verified_inventory ?? item.inventory ?? "Not supplied")}</td>
        <td><div class="row-actions"><button type="button" data-cj-details="${esc(item.cj_product_id || "")}">Details</button><button type="button" data-cj-inventory="${esc(item.cj_product_id || "")}">Inventory</button>${item.cj_product_id===CJ_LUNCHBOX_ID?`<button type="button" data-cj-import="${esc(item.cj_product_id)}">Import $1.22 draft</button>`:""}</div></td>
      </tr>`).join("") : '<tr><td colspan="5" class="empty">No matching CJ products returned.</td></tr>';
      cjStatus.textContent = `CJ search complete. ${items.length} products returned. Nothing was imported or published.`;
      showCjResponse({ total_records: data.total_records, returned: data.returned, message: data.message });
    } catch (error) {
      cjStatus.textContent = error?.message || "CJ search failed.";
      cjResults.innerHTML = '<tr><td colspan="5" class="empty">Search failed. No products were changed.</td></tr>';
    }
  });
  cjResults.addEventListener("click", async (event) => {
    const detailsButton = event.target.closest("[data-cj-details]");
    const inventoryButton = event.target.closest("[data-cj-inventory]");
    const importButton = event.target.closest("[data-cj-import]");
    const button = detailsButton || inventoryButton || importButton;
    if (!button) return;
    const action = detailsButton ? "details" : inventoryButton ? "inventory" : "import";
    const productId = button.dataset.cjDetails || button.dataset.cjInventory || button.dataset.cjImport;
    if (!productId) return;
    cjStatus.textContent = action === "details" ? "Loading CJ product details…" : action === "inventory" ? "Checking CJ inventory…" : "Verifying the $1.22 CJ variant and importing a draft…";
    button.disabled = true;
    try {
      const { data, error } = await db.functions.invoke("cj-admin-gateway", {
        body: { action, productId }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || "CJ request failed");
      showCjResponse(data);
      if (action === "import") {
        if (productId !== CJ_LUNCHBOX_ID) throw new Error("This import is restricted to the selected lunch box.");
        const detailResult = await db.functions.invoke("cj-admin-gateway", { body: { action: "details", productId } });
        if (detailResult.error) throw detailResult.error;
        if (!detailResult.data?.success) throw new Error(detailResult.data?.message || "CJ details unavailable");
        const p = detailResult.data.product || {};
        const variants = p.variants || p.variantList || p.productSkuList || p.skuList || [];
        const match = variants.find(v => String(v.variantSku || v.sku || v.productSku || "") === CJ_LUNCHBOX_SKU
          && Math.abs(Number(v.variantSellPrice ?? v.sellPrice ?? v.price ?? v.variantPrice) - 1.22) < 0.005);
        if (!match) throw new Error("CJ details did not confirm the exact $1.22 variant SKU. No product was created.");
        const name = String(p.productNameEn || p.productName || p.name || "Portable Foldable Silicone Lunch Box").trim();
        const rawImages = [p.productImage, ...(Array.isArray(p.productImageList) ? p.productImageList : []),
          ...(Array.isArray(p.images) ? p.images : []), match.variantImage].filter(x => typeof x === "string" && /^https?:\/\//i.test(x));
        const gallery = [...new Set(rawImages)].slice(0, 12);
        if (!gallery.length) throw new Error("CJ did not return usable product pictures. No product was created.");
        const slug = "portable-foldable-silicone-lunch-box";
        const existing = await db.from("products").select("id").eq("slug", slug).maybeSingle();
        if (existing.error) throw existing.error;
        if (existing.data) throw new Error("This lunch box draft already exists in MYDIGI. No duplicate was created.");
        const productInsert = await db.from("products").insert({
          name, slug, description: String(p.description || p.productDescription || "Portable foldable silicone lunch box. International product supplied through CJdropshipping."),
          image_url: gallery[0], gallery_urls: gallery, selling_price: 0, is_published: false,
          stock_status: "out_of_stock", product_type: "international", product_format: "physical",
          show_variant_selector: true, qikink_enabled: false
        }).select("id").single();
        if (productInsert.error) throw productInsert.error;
        const supplierId = "a5100fcd-444f-47fd-ad40-722364efda77";
        const supplierInsert = await db.from("supplier_products").insert({
          supplier_id: supplierId, product_id: productInsert.data.id, supplier_sku: CJ_LUNCHBOX_SKU,
          supplier_cost: 1.22, supplier_stock: 0,
          supplier_product_url: "https://www.cjdropshipping.com/product/portable-foldable-silicone-lunch-box-p-" + productId.toLowerCase(),
          last_synced_at: new Date().toISOString()
        });
        if (supplierInsert.error) {
          await db.from("products").delete().eq("id", productInsert.data.id);
          throw supplierInsert.error;
        }
        const variantInsert = await db.from("product_variants").insert({
          product_id: productInsert.data.id, variant_name: String(match.variantNameEn || match.variantName || match.variantKey || "Lowest-price variant"),
          supplier_variant_id: String(match.vid || match.variantId || match.id || ""), supplier_sku: CJ_LUNCHBOX_SKU,
          supplier_cost: 1.22, image_url: match.variantImage || gallery[0], is_active: true
        });
        if (variantInsert.error) {
          await db.from("supplier_products").delete().eq("product_id", productInsert.data.id);
          await db.from("products").delete().eq("id", productInsert.data.id);
          throw variantInsert.error;
        }
        cjStatus.textContent = "Imported as an unpublished draft. $1.22 variant and pictures saved. Selling price and live stock still need verification; it is not visible to customers.";
        await loadAll();
      } else {
        cjStatus.textContent = action === "details"
          ? "CJ product details retrieved. No MYDIGI product was changed."
          : "CJ inventory retrieved. No MYDIGI stock value was changed.";
      }
    } catch (error) {
      cjStatus.textContent = error?.message || "CJ request failed.";
    } finally {
      button.disabled = false;
    }
  });

  $("#qikink-audit-orders").addEventListener("click", async () => {
    const button = $("#qikink-audit-orders");
    const message = $("#qikink-audit-message");
    const results = $("#qikink-audit-results");
    button.disabled = true;
    message.textContent = "Reading existing Qikink Sandbox orders…";
    results.hidden = true;
    results.textContent = "";
    try {
      const { data, error } = await db.functions.invoke("qikink-sandbox-audit-orders", { body: {} });
      if (error) throw error;
      results.textContent = JSON.stringify(data, null, 2);
      results.hidden = false;
      message.textContent = data?.success
        ? "Read-only audit complete. Review matching orders below. No orders were created."
        : "Audit could not be completed. No orders were created. See details below.";
    } catch (error) {
      let detail = error?.message || "Unknown audit error";
      try {
        const response = error?.context;
        if (response && typeof response.clone === "function") {
          const body = await response.clone().text();
          if (body) {
            try { results.textContent = JSON.stringify(JSON.parse(body), null, 2); }
            catch { results.textContent = body; }
            results.hidden = false;
          }
        }
      } catch {}
      message.textContent = "Read-only audit failed; no orders were created. " + detail;
    } finally {
      button.disabled = false;
    }
  });

  $("#qikink-test-orders").addEventListener("click", async () => {
    if (!confirm("Place the three requested Qikink SANDBOX test orders? These are not live orders, but Qikink will create test records.")) return;
    const button = $("#qikink-test-orders");
    const message = $("#qikink-test-message");
    const results = $("#qikink-test-results");
    button.disabled = true;
    message.textContent = "Submitting the three Sandbox tests…";
    results.hidden = true;
    results.textContent = "";
    try {
      const { data, error } = await db.functions.invoke("qikink-sandbox-test-orders", {
        body: { confirm: true }
      });
      if (error) throw error;
      results.textContent = JSON.stringify(data, null, 2);
      results.hidden = false;
      if (data?.all_success) {
        message.textContent = "All three Sandbox test orders were accepted. Copy the request and response payloads for Qikink.";
        button.textContent = "3 Sandbox tests submitted";
      } else {
        const count = Number(data?.successful_orders || 0);
        message.textContent = count + " of 3 test orders succeeded. Do not retry; share these results for diagnosis.";
        button.disabled = false;
      }
    } catch (error) {
      let detail = error?.message || "Unknown error";
      let responseBody = "";
      try {
        const response = error?.context;
        if (response && typeof response.clone === "function") {
          responseBody = await response.clone().text();
          if (responseBody) {
            try {
              const parsed = JSON.parse(responseBody);
              detail += "\\n" + JSON.stringify(parsed, null, 2);
              results.textContent = JSON.stringify(parsed, null, 2);
            } catch {
              detail += "\\n" + responseBody;
              results.textContent = responseBody;
            }
            results.hidden = false;
          }
        }
      } catch (readError) {
        detail += "\\nCould not read server response: " + (readError?.message || "unknown");
      }
      message.textContent = "Test submission failed. Do not retry until Qikink Sandbox orders are checked.\\n" + detail;
      // A failed response may follow partial acceptance by Qikink; keep the button disabled to prevent duplicate orders.
      button.disabled = true;
      button.textContent = "Check Sandbox results before retrying";
    }
  });

  db.auth.getSession().then(({data,error})=>{if(error)throw error;return requireAdmin(data.session);}).catch(err=>say("#global-error",err.message||"Could not initialise admin.",true));
  db.auth.onAuthStateChange((_event,session)=>{if(!session)showLogin();});
})();
