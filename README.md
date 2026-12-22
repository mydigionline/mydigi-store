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
