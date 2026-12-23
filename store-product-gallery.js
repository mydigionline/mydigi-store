// MYDIGI Store — six-photo product gallery
// Photo 1 is the main image. Photos 2–6 are selectable thumbnails.
(() => {
  "use strict";

  const config = window.MYDIGI_STORE_CONFIG;
  const grid = document.querySelector("#product-grid");

  if (
    !window.supabase ||
    !config?.supabaseUrl ||
    !config?.supabaseAnonKey ||
    !grid
  ) return;

  const db = window.supabase.createClient(
    config.supabaseUrl,
    config.supabaseAnonKey
  );

  // Each product stores six positions in gallery_urls:
  // [Photo 1, Photo 2, Photo 3, Photo 4, Photo 5, Photo 6]
  const photosByProduct = new Map();

  const style = document.createElement("style");
  style.textContent = `
    .mydigi-gallery {
      display: flex;
      gap: 7px;
      overflow-x: auto;
      padding: 9px 12px;
      background: #f7f4ed;
      border-top: 1px solid #e8e1d6;
    }
    .mydigi-gallery button {
      flex: 0 0 54px;
      width: 54px;
      height: 54px;
      padding: 2px;
      border: 1px solid #d9d0c3;
      border-radius: 4px;
      background: #fff;
    }
    .mydigi-gallery button[aria-pressed="true"] {
      border: 2px solid #c96a35;
    }
    .mydigi-gallery img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  `;
  document.head.appendChild(style);

  function getMainImage(card, productId, productName) {
    let main = card.querySelector("[data-product-image]");
    if (!main) return null;

    if (main.tagName !== "IMG") {
      const image = document.createElement("img");
      image.className = "product-image";
      image.dataset.productImage = productId;
      image.alt = productName || "Product";
      image.loading = "lazy";
      main.replaceWith(image);
      main = image;
    }

    return main;
  }

  function applyGallery(card) {
    const mainNode = card.querySelector("[data-product-image]");
    if (!mainNode) return;

    const productId = String(mainNode.getAttribute("data-product-image"));
    const slots = photosByProduct.get(productId);
    if (!slots) return;

    const productName = card.querySelector("h3")?.textContent || "Product";
    const main = getMainImage(card, productId, productName);
    if (!main) return;

    // Photo 1 is always the preferred large/main image.
    const photo1 = slots[0];
    if (photo1 && main.src !== photo1) {
      main.src = photo1;
      main.alt = productName;
    }

    // Rebuild only the thumbnail strip for Photos 2–6.
    card.querySelector(".mydigi-gallery")?.remove();

    const galleryPhotos = slots
      .slice(1, 6)
      .map((url, index) => ({ url, slot: index + 2 }))
      .filter(photo => Boolean(photo.url));

    if (!galleryPhotos.length) return;

    const strip = document.createElement("div");
    strip.className = "mydigi-gallery";
    strip.setAttribute("aria-label", "More product photos");

    galleryPhotos.forEach(photo => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", `Show Photo ${photo.slot}`);
      button.setAttribute("aria-pressed", String(main.src === photo.url));

      const thumbnail = document.createElement("img");
      thumbnail.src = photo.url;
      thumbnail.alt = `Product photo ${photo.slot}`;
      thumbnail.loading = "lazy";

      button.appendChild(thumbnail);
      button.addEventListener("click", () => {
        const currentMain = getMainImage(card, productId, productName);
        if (!currentMain) return;

        currentMain.src = photo.url;
        currentMain.alt = productName;

        strip.querySelectorAll("button").forEach(item => {
          item.setAttribute("aria-pressed", "false");
        });
        button.setAttribute("aria-pressed", "true");
      });

      strip.appendChild(button);
    });

    main.insertAdjacentElement("afterend", strip);
  }

  function applyAll() {
    grid.querySelectorAll(".product-card").forEach(applyGallery);
  }

  const observer = new MutationObserver(applyAll);
  observer.observe(grid, { childList: true });

  db.from("products")
    .select("id,gallery_urls")
    .eq("is_published", true)
    .then(({ data, error }) => {
      if (error) {
        console.warn("MYDIGI product gallery:", error.message);
        return;
      }

      (data || []).forEach(product => {
        const slots = Array.isArray(product.gallery_urls)
          ? product.gallery_urls.slice(0, 6)
          : [];

        while (slots.length < 6) slots.push("");

        photosByProduct.set(String(product.id), slots);
      });

      applyAll();
    });
})();
