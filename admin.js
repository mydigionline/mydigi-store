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
    const {data,error}=await db.from("admin_users").select("user_id").eq("user_id",session.user.id).maybeSingle();
    if(error) throw error;
    if(!data) { await db.auth.signOut(); showLogin(); say("#login-message","This account is not authorised as a MYDIGI Store admin.",true); return; }
    $("#login-panel").hidden=true;$("#admin-panel").hidden=false;$("#logout").hidden=false;$("#admin-email").textContent=session.user.email||"Signed in";
    await loadAll();
  }
  function showLogin(){ $("#login-panel").hidden=false;$("#admin-panel").hidden=true;$("#logout").hidden=true; }
  async function loadAll(){
    const [p,c,k]=await Promise.all([
      db.from("products").select("id,name,slug,description,image_url,selling_price,offer_price,offer_starts_at,offer_ends_at,offer_enabled,is_published,category_id,created_at,product_costs(unit_cost)").order("created_at",{ascending:false}),
      db.from("categories").select("id,name,slug,is_active").order("name"),
      db.from("categories").select("id",{count:"exact",head:true})
    ]);
    if(p.error) throw p.error;if(c.error) throw c.error;
    products=(p.data||[]).map(x=>{const pc=Array.isArray(x.product_costs)?x.product_costs[0]:x.product_costs;return {...x,unit_cost:pc?.unit_cost??0};});
    categories=c.data||[];
    $("#product-count").textContent=products.length;
    $("#published-count").textContent=products.filter(x=>x.is_published).length;
    $("#category-count").textContent=k.count??categories.length;
    renderCategories();renderProducts();
  }
  function renderCategories(){
    $("#category").innerHTML='<option value="">Uncategorised</option>'+categories.filter(c=>c.is_active).map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("");
    $("#category-items").innerHTML=categories.map(c=>`<span class="category-chip">${esc(c.name)}${c.is_active?"":" (inactive)"}<button type="button" data-toggle-category="${c.id}" data-active="${c.is_active}" aria-label="Toggle ${esc(c.name)}">${c.is_active?"×":"+"}</button></span>`).join("")||'<p class="empty">No categories yet.</p>';
  }
  <td>${money(p.selling_price)}</td>
    const q=$("#filter").value.trim().toLowerCase();
    const rows=products.filter(p=>(p.name+" "+p.slug).toLowerCase().includes(q));
    $("#products-body").innerHTML=rows.length?rows.map(p=>{
      const margin=Number(p.selling_price)>0?((Number(p.selling_price)-Number(p.unit_cost))/Number(p.selling_price))*100:0;
      return `<tr><td><strong>${esc(p.name)}</strong><small>${esc(p.slug)}</small></td><td>${money(p.selling_price)}</td><td>${money(p.unit_cost)}</td><td>${margin.toFixed(1)}%</td><td><span class="status ${p.is_published?"live":""}">${p.is_published?"Published":"Draft"}</span></td><td><div class="row-actions"><button data-edit="${p.id}">Edit</button><button data-delete="${p.id}">Delete</button></div></td></tr>`;
    }).join(""):'<tr><td colspan="6" class="empty">No products found.</td></tr>';
  }
  function toLocalInput(value){
  if(!value)return "";
  const d=new Date(value);
  const pad=n=>String(n).padStart(2,"0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function resetForm(){
  $("#product-form").reset();
  $("#product-id").value="";
  $("#unit-cost").value="0";
  $("#offer-price").value="";
  $("#offer-start").value="";
  $("#offer-end").value="";
  $("#offer-enabled").checked=false;
  $("#form-title").textContent="Add product";
  $("#save-message").textContent="";
  $("#margin-preview").textContent="—";
}

function fillForm(p){
  $("#product-id").value=p.id;
  $("#name").value=p.name;
  $("#slug").value=p.slug;
  $("#category").value=p.category_id||"";
  $("#image-url").value=p.image_url||"";
  $("#description").value=p.description||"";
  $("#selling-price").value=p.selling_price;
  $("#unit-cost").value=p.unit_cost;
  $("#published").checked=p.is_published;
  $("#offer-price").value=p.offer_price??"";
  $("#offer-start").value=toLocalInput(p.offer_starts_at);
  $("#offer-end").value=toLocalInput(p.offer_ends_at);
  $("#offer-enabled").checked=p.offer_enabled===true;
  $("#form-title").textContent="Edit product";
  updateMargin();
  window.scrollTo({top:0,behavior:"smooth"});
}
  function updateMargin(){
    const price=Number($("#selling-price").value),cost=Number($("#unit-cost").value);
    $("#margin-preview").textContent=price>0?`${money(price-cost)} · ${((price-cost)/price*100).toFixed(1)}%`:"—";
  }
  $("#name").addEventListener("input",()=>{if(!$("#product-id").value)$("#slug").value=slugify($("#name").value);});
  $("#selling-price").addEventListener("input",updateMargin);$("#unit-cost").addEventListener("input",updateMargin);
  $("#reset-form").addEventListener("click",resetForm);$("#filter").addEventListener("input",renderProducts);
  $("#product-form").addEventListener("submit",async e=>{
    e.preventDefault();say("#save-message","Saving…");
    const id=$("#product-id").value;
    const sellingPrice=Number($("#selling-price").value);
const offerInput=$("#offer-price").value.trim();
const offerPrice=offerInput?Number(offerInput):null;
const startInput=$("#offer-start").value;
const endInput=$("#offer-end").value;
const offerEnabled=$("#offer-enabled").checked;

if(offerPrice!==null&&(!Number.isFinite(offerPrice)||offerPrice<=0||offerPrice>=sellingPrice)){
  say("#save-message","Offer price must be greater than zero and lower than selling price.",true);
  return;
}

if(offerEnabled&&(!offerPrice||!startInput||!endInput)){
  say("#save-message","Enter offer price, start time and end time.",true);
  return;
}

if(startInput&&endInput&&new Date(endInput)<=new Date(startInput)){
  say("#save-message","Offer end time must be after start time.",true);
  return;
}

const payload={
  name:$("#name").value.trim(),
  slug:slugify($("#slug").value),
  category_id:$("#category").value||null,
  description:$("#description").value.trim()||null,
  image_url:$("#image-url").value.trim()||null,
  selling_price:sellingPrice,
  offer_price:offerPrice,
  offer_starts_at:startInput?new Date(startInput).toISOString():null,
  offer_ends_at:endInput?new Date(endInput).toISOString():null,
  offer_enabled:offerEnabled,
  is_published:$("#published").checked
};
    try{
      let productId=id;
      if(id){const r=await db.from("products").update(payload).eq("id",id).select("id").single();if(r.error)throw r.error;productId=r.data.id;}
      else{const r=await db.from("products").insert(payload).select("id").single();if(r.error)throw r.error;productId=r.data.id;}
      const cost=await db.from("product_costs").upsert({product_id:productId,unit_cost:Number($("#unit-cost").value),updated_at:new Date().toISOString()},{onConflict:"product_id"});
      if(cost.error)throw cost.error;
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
  db.auth.getSession().then(({data,error})=>{if(error)throw error;return requireAdmin(data.session);}).catch(err=>say("#global-error",err.message||"Could not initialise admin.",true));
  db.auth.onAuthStateChange((_event,session)=>{if(!session)showLogin();});
})();
