(() => {
"use strict";
const cfg=window.MYDIGI_STORE_CONFIG;
if(!window.supabase||!cfg?.supabaseUrl||!cfg?.supabaseAnonKey)return;
const db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey),$=s=>document.querySelector(s);
const panel=document.createElement("section");panel.className="panel";panel.id="qikink-mapping";
panel.innerHTML=`<p class="eyebrow">SUPPLIER INTEGRATION</p><h2>Qikink SKU mapping</h2>
<p>First create and save your designed products in Qikink → My Products. Then map each MYDIGI colour/size option to the exact, case-sensitive Store SKU from Qikink → Products → SKU Descriptions.</p>
<label>MYDIGI product<select id="qk-product"><option value="">Loading products…</option></select></label>
<label>Variant (colour / size)<input id="qk-variant" maxlength="120" placeholder="Example: Black / XL"></label>
<label>Exact Qikink Store SKU<input id="qk-sku" maxlength="100" placeholder="Paste SKU exactly"></label>
<button class="primary" id="qk-save" type="button">Save SKU mapping</button><p id="qk-status" class="message" role="status"></p>
<p class="footnote">This mapping connects a MYDIGI product option to Qikink. Qikink's custom-site workflow requires creating product mockups/designs and adding product details manually; this does not scrape Qikink's private catalogue.</p>`;
const productsPanel=$("#products-body")?.closest(".panel");if(!productsPanel)return;productsPanel.insertAdjacentElement("afterend",panel);
const queue=document.createElement("section");queue.className="panel";queue.id="qikink-orders";
queue.innerHTML=`<p class="eyebrow">FULFILMENT</p><h2>Paid orders for Qikink</h2><p>Only send an order after confirming all its Qikink variant SKUs are mapped. Sandbox is safe for test submissions; Live creates real print jobs.</p><button class="secondary" id="qk-refresh" type="button">Refresh paid orders</button><div id="qk-orders-list" class="table-wrap"><p>Sign in to load paid orders.</p></div><p id="qk-order-status" class="message" role="status"></p>`;
panel.insertAdjacentElement("afterend",queue);
const status=(m,e=false)=>{const x=$("#qk-status");x.textContent=m;x.classList.toggle("error",e)};
const orderStatus=(m,e=false)=>{const x=$("#qk-order-status");x.textContent=m;x.classList.toggle("error",e)};
async function invoke(payload){const {data,error}=await db.functions.invoke("qikink-submit-order",{body:payload});if(error)throw error;if(data?.error)throw new Error(data.error);return data}
async function loadOrders(){const box=$("#qk-orders-list");box.textContent="Loading paid orders…";try{const data=await invoke({action:"list_paid"});const orders=data.orders||[];box.innerHTML=orders.length?'<table><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Qikink status</th><th>Action</th></tr></thead><tbody>'+orders.map(o=>'<tr><td>'+esc(o.order_number)+'<small>'+new Date(o.created_at).toLocaleString()+'</small></td><td>'+esc(o.customer_name||"Customer")+'</td><td>₹'+Number(o.total_amount).toFixed(2)+'</td><td>'+esc(o.qikink_status)+'</td><td>'+(o.qikink_status==="not_submitted"?'<button type="button" data-qk-dispatch="'+esc(o.id)+'">Send to Qikink</button>':o.qikink_status==="submitted"?'Submitted · '+esc(o.qikink_order_id||"ref pending"):'Manual review required')+'</td></tr>').join("")+'</tbody></table>':'<p>No paid orders found.</p>';orderStatus('Environment: '+data.environment+'. Orders are shown newest first.')}catch(e){box.textContent="Could not load orders.";orderStatus(e.message||"Request failed.",true)}}

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function load(){const {data,error}=await db.from("products").select("id,name").order("name");if(error)throw error;$("#qk-product").innerHTML='<option value="">Choose product</option>'+(data||[]).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")}
$("#qk-refresh").addEventListener("click",loadOrders);
$("#qikink-orders").addEventListener("click",async e=>{const b=e.target.closest("[data-qk-dispatch]");if(!b)return;if(!confirm("Send this paid order to Qikink? In Live mode this creates a real print/fulfilment order and may not be cancellable."))return;b.disabled=true;orderStatus("Submitting to Qikink…");try{const result=await invoke({order_id:b.dataset.qkDispatch});orderStatus("Submitted to Qikink. Reference: "+(result.qikink_order_id||result.qikink_order_number||"accepted"));await loadOrders()}catch(err){orderStatus(err.message||"Submission failed. Check Qikink dashboard before retrying.",true)}finally{b.disabled=false}});
$("#qk-save").addEventListener("click",async()=>{const productId=$("#qk-product").value,name=$("#qk-variant").value.trim(),sku=$("#qk-sku").value.trim();if(!productId||!name||!sku)return status("Choose a product and enter the variant name and exact Qikink SKU.",true);const b=$("#qk-save");b.disabled=true;status("Saving mapping…");try{const {data:existing,error:findError}=await db.from("product_variants").select("id").eq("product_id",productId).eq("variant_name",name).maybeSingle();if(findError)throw findError;const result=existing?await db.from("product_variants").update({qikink_sku:sku,is_active:true}).eq("id",existing.id):await db.from("product_variants").insert({product_id:productId,variant_name:name,qikink_sku:sku,is_active:true});if(result.error)throw result.error;status("Saved. Select this exact variant name in the product catalogue.");$("#qk-variant").value="";$("#qk-sku").value=""}catch(e){status(e.message||"Could not save SKU.",true)}finally{b.disabled=false}});
db.auth.getSession().then(({data,error})=>{if(error)status(error.message,true);else if(data.session){load().catch(e=>status(e.message,true));loadOrders()}});
db.auth.onAuthStateChange((_e,s)=>{if(s){load().catch(e=>status(e.message,true));loadOrders()}});
})();
