// MYDIGI Store: public catalogue connection + local cart preview.
// Checkout deliberately remains disabled until secure server-side order processing exists.
const demoProducts = [
  {id:"demo-1",name:"Everyday Storage Basket",category:"Home & Living",selling_price:499,mark:"HOME"},
  {id:"demo-2",name:"Minimal Desk Organizer",category:"Office & Stationery",selling_price:349,mark:"WORK"},
  {id:"demo-3",name:"Classic Cotton Tote",category:"Fashion & Accessories",selling_price:299,mark:"STYLE"},
  {id:"demo-4",name:"Kitchen Utility Set",category:"Kitchen",selling_price:599,mark:"COOK"},
  {id:"demo-5",name:"Travel Essentials Pouch",category:"Travel",selling_price:279,mark:"TRAVEL"},
  {id:"demo-6",name:"Personal Care Kit",category:"Beauty & Personal Care",selling_price:399,mark:"CARE"},
  {id:"demo-7",name:"Fitness Resistance Bands",category:"Sports & Fitness",selling_price:449,mark:"MOVE"},
  {id:"demo-8",name:"LED Study Light",category:"Electronics",selling_price:699,mark:"TECH"}
];
let products = [...demoProducts], categories = ["All",...new Set(demoProducts.map(p=>p.category))];
let selectedCategory="All", cart=[];
const $ = s => document.querySelector(s);
const money = n => "₹" + Number(n||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const safe = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function renderCategories(){
  $("#category-list").innerHTML=categories.map(c=>`<button class="category-chip ${c===selectedCategory?"active":""}" data-category="${safe(c)}">${safe(c)}</button>`).join("");
}
function renderProducts(){
  const q=$("#search").value.trim().toLowerCase();
  const shown=products.filter(p=>(selectedCategory==="All"||p.category===selectedCategory)&&(`${p.name} ${p.category}`.toLowerCase().includes(q)));
  $("#product-grid").innerHTML=shown.length?shown.map(p=>`<article class="product-card">${p.image_url?`<img class="product-image" src="${safe(p.image_url)}" alt="${safe(p.name)}" loading="lazy">`:`<div class="product-art">${safe(p.mark||"MYD")}</div>`}<div class="product-info"><span class="product-category">${safe(p.category||"General")}</span><h3>${safe(p.name)}</h3><div class="product-bottom"><span class="price">${money(p.selling_price)}</span><button class="add-button" data-add="${safe(p.id)}">Add to cart</button></div></div></article>`).join(""):"<p>No products found in this category.</p>";
}
function renderCart(){
  $("#cart-count").textContent=cart.reduce((n,p)=>n+p.qty,0);
  $("#cart-total").textContent=money(cart.reduce((n,p)=>n+p.selling_price*p.qty,0));
  $("#cart-items").innerHTML=cart.length?cart.map(p=>`<div class="cart-row"><span>${safe(p.name)}<br><small>${p.qty} × ${money(p.selling_price)}</small></span><span>${money(p.selling_price*p.qty)}<br><button data-remove="${safe(p.id)}">Remove</button></span></div>`).join(""):'<p class="empty-cart">Your cart is empty.</p>';
}
async function loadCatalogue(){
  const cfg=window.MYDIGI_STORE_CONFIG;
  if(!window.supabase||!cfg?.supabaseUrl||!cfg?.supabaseAnonKey){
    $("#catalogue-notice").textContent="Demo catalogue shown. Supabase client/configuration is not available.";
    return;
  }
  try{
    const client=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
    const [catResult,productResult]=await Promise.all([
      client.from("categories").select("name").eq("is_active",true).order("name"),
      client.from("products").select("id,name,description,image_url,selling_price,category_id,categories(name)").eq("is_published",true).order("created_at",{ascending:false})
    ]);
    if(catResult.error) throw catResult.error;
    if(productResult.error) throw productResult.error;
    if(productResult.data?.length){
      products=productResult.data.map(p=>({...p,category:p.categories?.name||"General",mark:(p.name||"MYD").slice(0,5).toUpperCase()}));
      categories=["All",...(catResult.data||[]).map(c=>c.name)];
      $("#catalogue-notice").textContent="Live catalogue connected to the MYDIGI Store database. Only published products are displayed.";
    }else{
      products=[...demoProducts];
      categories=["All",...(catResult.data||[]).map(c=>c.name),...demoProducts.map(p=>p.category)].filter((v,i,a)=>a.indexOf(v)===i);
      $("#catalogue-notice").textContent="Database connected. No published products yet, so sample preview products are shown. Add products and publish them from the future Admin tools.";
    }
    renderCategories();renderProducts();
  }catch(err){
    console.error("MYDIGI Store catalogue error:",err);
    $("#catalogue-notice").textContent="Could not read the database catalogue. Showing sample products for now. Check Supabase table names and public read policies.";
  }
}
$("#category-list").addEventListener("click",e=>{const b=e.target.closest("[data-category]");if(!b)return;selectedCategory=b.dataset.category;renderCategories();renderProducts();});
$("#product-grid").addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(!b)return;const p=products.find(x=>String(x.id)===b.dataset.add);if(!p)return;const old=cart.find(x=>String(x.id)===String(p.id));old?old.qty++:cart.push({...p,qty:1});renderCart();});
$("#cart-items").addEventListener("click",e=>{const b=e.target.closest("[data-remove]");if(!b)return;cart=cart.filter(x=>String(x.id)!==b.dataset.remove);renderCart();});
$("#search").addEventListener("input",renderProducts);
const drawer=$("#cart-drawer"),backdrop=$("#drawer-backdrop");
function openCart(){drawer.classList.add("open");drawer.setAttribute("aria-hidden","false");backdrop.hidden=false;}
function closeCart(){drawer.classList.remove("open");drawer.setAttribute("aria-hidden","true");backdrop.hidden=true;}
$("#open-cart").addEventListener("click",openCart);$("#close-cart").addEventListener("click",closeCart);backdrop.addEventListener("click",closeCart);
$("#checkout").addEventListener("click",()=>alert("Checkout is not enabled. No order or payment has been placed."));
$("#year").textContent=new Date().getFullYear();
renderCategories();renderProducts();renderCart();loadCatalogue();
