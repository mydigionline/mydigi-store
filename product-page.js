(()=> {
  const root=document.getElementById("product-detail");
  const cfg=window.MYDIGI_STORE_CONFIG;
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const price=n=>"₹"+Number(n||0).toLocaleString("en-IN",{maximumFractionDigits:2});
  const meta=(name,content)=>{const attr=name.startsWith("og:")?"property":"name";let el=document.querySelector('meta['+attr+'="'+name+'"]');if(!el){el=document.createElement("meta");el.setAttribute(attr,name);document.head.appendChild(el);}el.content=content;};
  const slug=new URLSearchParams(location.search).get("slug");
  document.getElementById("year").textContent=new Date().getFullYear();
  if(!slug){root.innerHTML='<div class="detail-error"><h1>Product not found</h1><p>Choose a product from the MYDIGI Store catalogue.</p><a class="primary-button" href="./#products">Browse products</a></div>';return;}
  if(!window.supabase||!cfg?.supabaseUrl||!cfg?.supabaseAnonKey){root.textContent="Product details are temporarily unavailable. Please return to the store.";return;}
  const db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
  async function load(){
    try{
      const {data:p,error}=await db.from("products").select("id,name,slug,description,image_url,gallery_urls,selling_price,offer_price,offer_enabled,stock_status,product_type,categories(name)").eq("slug",slug).eq("is_published",true).maybeSingle();
      if(error)throw error;
      if(!p){root.innerHTML='<div class="detail-error"><h1>Product not found</h1><p>This product is not currently published.</p><a class="primary-button" href="./#products">Browse products</a></div>';return;}
      const {data:variants,error:variantError}=await db.from("product_variants").select("id,variant_name,image_url").eq("product_id",p.id).eq("is_active",true).order("variant_name");
      if(variantError)throw variantError;
      const offer=p.offer_enabled===true&&Number(p.offer_price)>0&&Number(p.offer_price)<Number(p.selling_price);
      const images=[p.image_url,...(Array.isArray(p.gallery_urls)?p.gallery_urls:[])].filter((v,i,a)=>v&&a.indexOf(v)===i);
      const available=p.stock_status==="in_stock";
      const displayPrice=offer?'<del>'+price(p.selling_price)+'</del> '+price(p.offer_price):price(p.selling_price);
      document.title=p.name+" | MYDIGI Store";
      meta("description",(p.description||("Explore "+p.name+" at MYDIGI Store. Check product details and availability online in India.")).replace(/\s+/g," ").slice(0,155));
      const canonical=location.origin+location.pathname+"?slug="+encodeURIComponent(p.slug);
      document.querySelector('link[rel="canonical"]').href=canonical;
      meta("og:title",p.name+" | MYDIGI Store");
      let schema={"@context":"https://schema.org","@type":"Product","name":p.name,"url":canonical,"brand":{"@type":"Brand","name":"MYDIGI Store"}};
      if(p.description)schema.description=p.description;
      if(images.length)schema.image=images;
      if(p.categories?.name)schema.category=p.categories.name;
      let ld=document.getElementById("product-jsonld");if(!ld){ld=document.createElement("script");ld.id="product-jsonld";ld.type="application/ld+json";document.head.appendChild(ld);}ld.textContent=JSON.stringify(schema);
      const internationalPolicy=p.product_type!=="domestic" ? '<p class="international-policy-indicator">International product · <a href="international-shipping-policy.html" target="_blank" rel="noopener noreferrer">Check international shipping &amp; import policy</a></p><p class="detail-description">Estimated delivery: 10–20 working days after order processing. Import duties, GST, customs clearance or courier handling charges may be payable separately by the recipient. Customs and international logistics may affect delivery time.</p>' : "";
      root.innerHTML='<div class="detail-layout"><div><img id="main-product-photo" class="detail-photo" src="'+esc(images[0]||"")+'" alt="'+esc(p.name)+'" '+(images.length?"":"hidden")+'><div class="detail-gallery">'+images.map((src,i)=>'<img src="'+esc(src)+'" alt="'+esc(p.name)+' photo '+(i+1)+'" data-gallery-index="'+i+'" aria-current="'+(i===0?'true':'false')+'">').join("")+'</div></div><section class="detail-copy"><span class="detail-category">'+esc(p.categories?.name||"MYDIGI Store")+'</span><h1>'+esc(p.name)+'</h1><div class="detail-price">'+displayPrice+'</div>'+(p.description?'<p class="detail-description">'+esc(p.description)+'</p>':'')+internationalPolicy+'<p class="detail-stock">'+(available?"Availability: In stock":"Availability: Out of stock")+'</p>'+(variants?.length?'<div class="detail-variants"><h2>Available options</h2><ul>'+variants.map(v=>'<li>'+esc(v.variant_name)+'</li>').join("")+'</ul></div>':'')+'<p class="detail-description">Product availability and order confirmation are subject to the store’s checkout checks. Please review the product details before ordering.</p><a class="primary-button detail-back" href="./#products">Return to MYDIGI Store</a></section></div>';
      const main=document.getElementById("main-product-photo");
      root.querySelectorAll("[data-gallery-index]").forEach(el=>el.addEventListener("click",()=>{main.src=el.src;root.querySelectorAll("[data-gallery-index]").forEach(x=>x.setAttribute("aria-current","false"));el.setAttribute("aria-current","true");}));
    }catch(err){console.error("Product detail load failed",err);root.innerHTML='<div class="detail-error"><h1>Product details unavailable</h1><p>Please try again later or contact MYDIGI Store support.</p><a class="primary-button" href="./#products">Return to store</a></div>';}
  }
  load();
})();