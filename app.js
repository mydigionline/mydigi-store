// MYDIGI Store: live catalogue, variant-aware cart and Cashfree hosted checkout.
// Display prices are previews only. Cashfree Edge Function revalidates price and stock.
let products=[],categories=["All"],selectedCategory="All",cart=[],db=null;
const $=s=>document.querySelector(s);
const money=n=>"₹"+Number(n||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const safe=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const activeOffer=p=>p.offer_enabled===true&&Number.isFinite(Number(p.offer_price))&&Number(p.offer_price)>0&&Number(p.offer_price)<Number(p.selling_price);
const effectivePrice=p=>activeOffer(p)?Number(p.offer_price):Number(p.selling_price);
function renderCategories(){
  $("#category-list").innerHTML=categories.map(c=>`<button class="category-chip ${c===selectedCategory?"active":""}" data-category="${safe(c)}">${safe(c)}</button>`).join("");
}
function renderProducts(){
  const q=$("#search").value.trim().toLowerCase();
  const shown=products.filter(p=>(selectedCategory==="All"||p.category===selectedCategory)&&(`${p.name} ${p.category} ${p.description||""}`.toLowerCase().includes(q)));
  $("#product-grid").innerHTML=shown.length?shown.map(p=>{
    const variants=p.variants||[];
    const variantControl=variants.length?`<label class="variant-label" for="variant-${safe(p.id)}">Choose colour</label><select class="variant-select" id="variant-${safe(p.id)}" data-variant-for="${safe(p.id)}" required><option value="">Select a colour</option>${variants.map(v=>`<option value="${safe(v.id)}">${safe(v.variant_name)}</option>`).join("")}</select>`:"";
    const priceDisplay=activeOffer(p)?`<del>${money(p.selling_price)}</del> <strong>${money(p.offer_price)}</strong>`:money(p.selling_price);
    const out=p.stock_status==="out_of_stock";
    return `<article class="product-card">
      ${p.image_url?`<img class="product-image" data-product-image="${safe(p.id)}" src="${safe(p.image_url)}" alt="${safe(p.name)}" loading="lazy">`:`<div class="product-art" data-product-image="${safe(p.id)}">${safe((p.name||"MYD").slice(0,5).toUpperCase())}</div>`}
      <div class="product-info"><span class="product-category">${safe(p.category||"General")}</span><h3>${safe(p.name)}</h3>
      ${p.description?`<p class="product-description">${safe(p.description)}</p>`:""}
      ${variantControl}<div class="product-bottom"><span class="price">${priceDisplay}</span>
      ${out?'<span class="stock-out">Out of Stock</span>':`<button class="add-button" data-add="${safe(p.id)}">Add to cart</button>`}</div></div></article>`;
  }).join(""):"<p>No products found in this category.</p>";
}
function renderCart(){
  $("#cart-count").textContent=cart.reduce((n,p)=>n+p.qty,0);
  $("#cart-total").textContent=money(cart.reduce((n,p)=>n+p.selling_price*p.qty,0));
  $("#cart-items").innerHTML=cart.length?cart.map((p,i)=>`<div class="cart-row"><span>${safe(p.name)}${p.variant_name?`<br><small>Colour: ${safe(p.variant_name)}</small>`:""}<br><small>${p.qty} × ${money(p.selling_price)}</small></span><span>${money(p.selling_price*p.qty)}<br><button data-remove="${i}">Remove</button></span></div>`).join(""):'<p class="empty-cart">Your cart is empty.</p>';
  $("#checkout").disabled=!cart.length;
}
async function loadCatalogue(){
  const cfg=window.MYDIGI_STORE_CONFIG;
  if(!window.supabase||!cfg?.supabaseUrl||!cfg?.supabaseAnonKey){$("#catalogue-notice").textContent="Database configuration is unavailable. Checkout is disabled.";renderCart();return;}
  db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
  try{
    const [cr,pr]=await Promise.all([
      db.from("categories").select("name").eq("is_active",true).order("name"),
      db.from("products").select("id,name,description,image_url,selling_price,offer_price,offer_enabled,stock_status,category_id,categories(name)").eq("is_published",true).order("created_at",{ascending:false})
    ]);
    if(cr.error)throw cr.error;if(pr.error)throw pr.error;
    const live=pr.data||[];let variants=[];
    if(live.length){
      const vr=await db.from("product_variants").select("id,product_id,variant_name,image_url").in("product_id",live.map(p=>p.id)).eq("is_active",true).order("variant_name");
      if(vr.error)throw new Error("Could not load product colour options. "+vr.error.message);
      variants=vr.data||[];
    }
    const byProduct=new Map();for(const v of variants){if(!byProduct.has(v.product_id))byProduct.set(v.product_id,[]);byProduct.get(v.product_id).push(v);}
    products=live.map(p=>({...p,category:p.categories?.name||"General",variants:byProduct.get(p.id)||[]}));
    categories=["All",...(cr.data||[]).map(c=>c.name)];
    $("#catalogue-notice").textContent=products.length?"Live catalogue connected. Published products only.":"No published products are available yet. Add and publish products in Admin.";
    renderCategories();renderProducts();renderCart();
  }catch(err){console.error(err);products=[];categories=["All"];renderCategories();renderProducts();renderCart();$("#catalogue-notice").textContent="Could not load the live catalogue or product options. Checkout is disabled until the database connection works.";}
}
$("#product-grid").addEventListener("change",e=>{
  const selector=e.target.closest("[data-variant-for]");if(!selector)return;
  const p=products.find(x=>String(x.id)===selector.dataset.variantFor);if(!p)return;
  const v=p.variants.find(x=>x.id===selector.value);
  const img=$("#product-grid").querySelector(`[data-product-image="${CSS.escape(String(p.id))}"]`);
  if(img&&v?.image_url){if(img.tagName==="IMG")img.src=v.image_url;else{const n=document.createElement("img");n.className="product-image";n.dataset.productImage=String(p.id);n.src=v.image_url;n.alt=p.name;n.loading="lazy";img.replaceWith(n);}}
});
$("#category-list").addEventListener("click",e=>{const b=e.target.closest("[data-category]");if(!b)return;selectedCategory=b.dataset.category;renderCategories();renderProducts();});
$("#product-grid").addEventListener("click",e=>{
  const b=e.target.closest("[data-add]");if(!b||b.disabled)return;
  const p=products.find(x=>String(x.id)===b.dataset.add);if(!p||p.stock_status==="out_of_stock")return;
  let variant=null;
  if((p.variants||[]).length){const sel=document.querySelector(`[data-variant-for="${CSS.escape(String(p.id))}"]`);variant=p.variants.find(v=>v.id===(sel?.value||""));if(!variant){$("#catalogue-notice").textContent=`Please choose a colour for ${p.name} before adding it to your cart.`;sel?.focus();return;}}
  const variantId=variant?.id||null,old=cart.find(x=>String(x.id)===String(p.id)&&(x.variant_id||null)===variantId);
  if(old)old.qty++;else cart.push({...p,selling_price:effectivePrice(p),variant_id:variantId,variant_name:variant?.variant_name||null,qty:1});
  renderCart();$("#catalogue-notice").textContent=`${p.name} added to your cart.`;
});
$("#cart-items").addEventListener("click",e=>{const b=e.target.closest("[data-remove]");if(!b)return;const i=Number(b.dataset.remove);if(Number.isInteger(i)&&i>=0&&i<cart.length)cart.splice(i,1);renderCart();});
$("#search").addEventListener("input",renderProducts);
const drawer=$("#cart-drawer"),backdrop=$("#drawer-backdrop"),modal=$("#checkout-modal");
function openCart(){drawer.classList.add("open");drawer.setAttribute("aria-hidden","false");backdrop.hidden=false;}
function closeCart(){drawer.classList.remove("open");drawer.setAttribute("aria-hidden","true");backdrop.hidden=true;}
$("#open-cart").addEventListener("click",openCart);$("#close-cart").addEventListener("click",closeCart);backdrop.addEventListener("click",closeCart);
$("#checkout").addEventListener("click",()=>{if(cart.length)modal.hidden=false;});
$("#close-checkout").addEventListener("click",()=>modal.hidden=true);
function showResult(message){const el=$("#payment-result");el.textContent=message;el.hidden=false;window.scrollTo({top:0,behavior:"smooth"});}
async function verifyReturnedPayment(){
  const params=new URLSearchParams(location.search);if(params.get("payment_return")!=="1")return;
  const orderId=params.get("order_id");if(!orderId)return;showResult("Checking your payment status securely with Cashfree…");
  try{
    const cfg=window.MYDIGI_STORE_CONFIG,response=await fetch(`${cfg.supabaseUrl}/functions/v1/cashfree-verify-payment`,{method:"POST",headers:{"Content-Type":"application/json","apikey":cfg.supabaseAnonKey},body:JSON.stringify({order_id:orderId})});
    const result=await response.json();if(!response.ok)throw new Error(result.error||"Payment status could not be verified.");
    if(result.payment_status==="paid"){cart=[];renderCart();showResult(`Payment successful. Your MYDIGI Store order ${result.order_number} is confirmed. Keep this order number for reference.`);}
    else showResult(`Cashfree reports this order as ${result.cashfree_status||"not yet paid"}. Your order is not confirmed yet. If money was deducted, contact store support with order number ${result.order_number||orderId}.`);
  }catch(err){showResult(`We could not verify the payment right now. Do not pay again until you check the Cashfree status. ${err.message}`);}
  history.replaceState({},document.title,location.pathname+location.hash);
}
$("#checkout-form").addEventListener("submit",async e=>{
  e.preventDefault();if(!cart.length||!db)return;
  const cfg=window.MYDIGI_STORE_CONFIG,customer=Object.fromEntries(new FormData(e.currentTarget).entries());
  const payload={items:cart.map(p=>({product_id:p.id,product_variant_id:p.variant_id,quantity:p.qty})),customer};
  const button=$("#pay-button"),message=$("#checkout-message");button.disabled=true;button.textContent="Creating secure payment…";message.textContent="";
  try{
    const response=await fetch(`${cfg.supabaseUrl}/functions/v1/cashfree-create-order`,{method:"POST",headers:{"Content-Type":"application/json","apikey":cfg.supabaseAnonKey},body:JSON.stringify(payload)});
    const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not create payment order.");
    if(!result.payment_session_id)throw new Error("Cashfree did not return a payment session.");
    if(typeof window.Cashfree!=="function")throw new Error("Cashfree checkout library did not load. Refresh and try again.");
    const cashfree=window.Cashfree({mode:result.environment==="production"?"production":"sandbox"});
    await cashfree.checkout({paymentSessionId:result.payment_session_id,redirectTarget:"_self"});
  }catch(err){message.textContent=err.message||"Checkout failed. Please try again.";button.disabled=false;button.textContent="Proceed to Cashfree payment";}
});
$("#year").textContent=new Date().getFullYear();renderCategories();renderProducts();renderCart();loadCatalogue();verifyReturnedPayment();
