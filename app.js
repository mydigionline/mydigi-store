// MYDIGI Store starter: front-end catalogue and cart preview only.
const products = [
  {id:1,name:"Everyday Storage Basket",category:"Home & Living",price:499,mark:"HOME"},
  {id:2,name:"Minimal Desk Organizer",category:"Office & Stationery",price:349,mark:"WORK"},
  {id:3,name:"Classic Cotton Tote",category:"Fashion & Accessories",price:299,mark:"STYLE"},
  {id:4,name:"Kitchen Utility Set",category:"Kitchen",price:599,mark:"COOK"},
  {id:5,name:"Travel Essentials Pouch",category:"Travel",price:279,mark:"TRAVEL"},
  {id:6,name:"Personal Care Kit",category:"Beauty & Personal Care",price:399,mark:"CARE"},
  {id:7,name:"Fitness Resistance Bands",category:"Sports & Fitness",price:449,mark:"MOVE"},
  {id:8,name:"LED Study Light",category:"Electronics",price:699,mark:"TECH"}
];
const categories = ["All","Home & Living","Fashion & Accessories","Kitchen","Electronics","Beauty & Personal Care","Office & Stationery","Sports & Fitness","Travel"];
let selectedCategory = "All";
let cart = [];
const money = n => "₹" + n.toLocaleString("en-IN");
const categoryList = document.querySelector("#category-list");
const productGrid = document.querySelector("#product-grid");
function renderCategories(){
  categoryList.innerHTML = categories.map(c => `<button class="category-chip ${c===selectedCategory?"active":""}" data-category="${c}">${c}</button>`).join("");
}
function renderProducts(){
  const query = document.querySelector("#search").value.trim().toLowerCase();
  const shown = products.filter(p => (selectedCategory==="All" || p.category===selectedCategory) && (p.name.toLowerCase().includes(query) || p.category.toLowerCase().includes(query)));
  productGrid.innerHTML = shown.length ? shown.map(p => `<article class="product-card"><div class="product-art">${p.mark}</div><div class="product-info"><span class="product-category">${p.category}</span><h3>${p.name}</h3><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${p.id}">Add to cart</button></div></div></article>`).join("") : "<p>No demo products match your search.</p>";
}
function renderCart(){
  const count = cart.reduce((s,x)=>s+x.qty,0);
  document.querySelector("#cart-count").textContent = count;
  document.querySelector("#cart-total").textContent = money(cart.reduce((s,x)=>s+x.price*x.qty,0));
  document.querySelector("#cart-items").innerHTML = cart.length ? cart.map(x=>`<div class="cart-row"><span>${x.name}<br><small>${x.qty} × ${money(x.price)}</small></span><span>${money(x.price*x.qty)}<br><button data-remove="${x.id}">Remove</button></span></div>`).join("") : '<p class="empty-cart">Your cart is empty.</p>';
}
categoryList.addEventListener("click",e=>{const b=e.target.closest("[data-category]");if(!b)return;selectedCategory=b.dataset.category;renderCategories();renderProducts();});
productGrid.addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(!b)return;const p=products.find(x=>x.id===Number(b.dataset.add));const existing=cart.find(x=>x.id===p.id);existing?existing.qty++:cart.push({...p,qty:1});renderCart();});
document.querySelector("#cart-items").addEventListener("click",e=>{const b=e.target.closest("[data-remove]");if(!b)return;cart=cart.filter(x=>x.id!==Number(b.dataset.remove));renderCart();});
document.querySelector("#search").addEventListener("input",renderProducts);
const drawer=document.querySelector("#cart-drawer"),backdrop=document.querySelector("#drawer-backdrop");
function openCart(){drawer.classList.add("open");drawer.setAttribute("aria-hidden","false");backdrop.hidden=false;}
function closeCart(){drawer.classList.remove("open");drawer.setAttribute("aria-hidden","true");backdrop.hidden=true;}
document.querySelector("#open-cart").addEventListener("click",openCart);
document.querySelector("#close-cart").addEventListener("click",closeCart);
backdrop.addEventListener("click",closeCart);
document.querySelector("#checkout").addEventListener("click",()=>alert("Checkout is not enabled in this starter version. No order or payment has been placed."));
document.querySelector("#year").textContent=new Date().getFullYear();
renderCategories();renderProducts();renderCart();
