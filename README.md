# MYDIGI Store

Independent storefront for the new `mydigionline` GitHub, Cloudflare and Supabase accounts.

## Included
- Static storefront with responsive layout, category filtering, search and cart preview.
- `config.js` connects to the new Supabase project using its public publishable key.
- `app.js` reads active categories and published products from Supabase.
- `supabase/schema.sql` is the initial database schema.

## Deploy
The current Cloudflare Worker deployment can serve this static site if its deployment is configured to serve the repository root. The repository root must contain `index.html`, `styles.css`, `config.js` and `app.js`.

## Supabase setup already expected
Project URL: `https://jtnbgijafhvnnmiklohr.supabase.co`

The browser key in `config.js` is a publishable key. It is not a service-role secret. Keep Row Level Security enabled. Public read policies should expose only active categories and published products.

## Current limitations
This is not yet a complete ecommerce checkout. Cart is browser-memory only. No order is submitted; no payment, authentication, inventory synchronization, supplier API, shipping, refunds or fulfilment is active. Do not accept customer payments until secure server-side order creation, payment verification and admin controls are implemented and tested.

## Next stage
Build an authenticated Admin area and secure server-side order/payment/supplier workflows. Never put service-role keys, payment secrets or supplier credentials in browser files.

## CJdropshipping Admin Catalogue

The Admin dashboard includes a read-only CJ catalogue search panel. It supports catalogue search, product details, and inventory lookup. It does not import, publish, change pricing, or update MYDIGI stock.

The browser calls the `cj-admin-gateway` Edge Function with the signed-in Supabase session. The gateway verifies the user and checks that the account is active in `admin_users` before forwarding the request to the existing CJ functions. The CJ function secret remains server-side and must never be added to `config.js` or browser code.

Before enabling this panel in production, deploy `supabase/functions/cj-admin-gateway/index.ts` as an Edge Function with JWT verification enabled. It uses the existing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `CJ_FUNCTION_SECRET` server environment variables. Keep the existing CJ functions unchanged.

The existing CJ shipping-quote function currently contains a fixed test product/variant and destination. It is not exposed through this Admin panel as a general shipping calculator.
