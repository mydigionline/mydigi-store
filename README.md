# MYDIGI Store

**Tagline:** Everything you need, one store.

This is the first standalone storefront starter for the new `mydigionline` GitHub account. It is independent of the existing MYDIGI portal and backend.

## Files
- `index.html` — storefront page
- `styles.css` — responsive styling
- `app.js` — demo catalogue, category filtering, search and cart preview
- `supabase/schema.sql` — initial database schema for a future backend
- `supabase/config.example.js` — example client configuration (no secrets)

## Publish on Cloudflare Pages
1. Push these files to the root of the new `mydigi-store` GitHub repository.
2. In a new, separate Cloudflare account, open **Workers & Pages → Create → Pages → Connect to Git**.
3. Select the new `mydigionline/mydigi-store` repository.
4. Framework preset: **None**. Build command: leave blank. Build output directory: `/`.
5. Deploy.

Do not use GitHub Pages for the commercial storefront. GitHub is the source-code repository; Cloudflare Pages is the hosting target.

## Important current limitations
This is a front-end preview, not a live ecommerce system. The product cards are sample data. Cart contents are held in browser memory only. Checkout is deliberately disabled. There is no payment gateway, live inventory, customer login, order creation, shipping calculation, supplier API, or fulfilment integration yet.

## Next implementation stage
Create a separate Supabase account and project, apply `supabase/schema.sql`, then implement and test secure server-side order creation, admin authentication, payment verification, supplier connectors, stock sync, shipping, cancellations and returns. Never put Supabase service-role keys, supplier credentials or payment secrets in browser code.
