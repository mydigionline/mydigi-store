# MYDIGI Store — Production Readiness Audit

**Audit date:** 2026-12-29  
**Audited branch:** `main`  
**Working branch:** `codex/production-readiness-audit`

This audit records repository-level findings. It does not claim that the live Supabase project, Cashfree account or Cloudflare deployment has been tested.

## Executive summary

The repository contains a static storefront, Supabase-backed catalogue/admin UI, Cashfree checkout client calls, SQL files and setup notes. It is **not yet verified as production-ready**. The working branch now contains a first draft of the missing admin migration and Cashfree Edge Function sources, but these have not been deployed or sandbox-tested.

## Findings and work status

### P0 — Payment backend was missing from main

- `app.js` calls `cashfree-create-order` and `cashfree-verify-payment`; setup notes also describe `cashfree-webhook`.
- The three Edge Function sources and payment migration have now been added to the working branch only.
- The code still requires review, schema validation, deployment and end-to-end Cashfree sandbox tests. Do not enable live payments yet.

### P0 — Admin authorization database setup was missing from main

- `admin.js` and `admin-product-photos.js` query `public.admin_users`.
- The working branch contains `supabase/admin-v1-migration.sql`, which creates admin membership, a boolean admin-check function, product variant support and admin RLS policies.
- Review the migration against the target project's live policies/schema before execution. It does not grant any admin user.

### P0 — Base schema does not match the current application

The root `schema.sql` does not define several fields/tables used by the current application, including product offer/stock/type/gallery fields and `product_variants`. The working branch admin migration adds these compatibility fields and the variants table. Confirm existing live columns and policies before running migrations.

### P1 — Product photo storage setup is incomplete

- `admin-product-photos.js` uploads to the Supabase Storage bucket `product-images`.
- Bucket creation, MIME/size restrictions and Storage RLS policies are not included in the current migration. Upload functionality should remain disabled until those policies are designed and tested.

### P1 — Checkout and order lifecycle are not verified

The new Edge Functions validate published products and variants, calculate prices server-side, create order records and reconcile Cashfree payments. They have not been deployed or tested. Remaining gaps include stock reservation/deduction, rate/abuse controls, restrictive CORS, refunds, COD order records, shipping charges, supplier fulfilment and admin order management.

## Safe next steps

1. Review the admin and Cashfree SQL migrations against the live Supabase schema/policies.
2. Review Edge Function code and restrict CORS to the production storefront origin.
3. Add automated syntax/type checks and test invalid/malicious checkout payloads.
4. Deploy only to a non-production Supabase project and test Cashfree sandbox payment/webhook flows.
5. Add Storage bucket policies for product photos.
6. Build authenticated order management and supplier/shipping workflows.
7. Only then prepare a reviewed pull request for production deployment.

## Scope limitations

This audit is based on the tracked GitHub repository at the time of inspection. It does not access Supabase project settings, live database schema/data, Edge Function deployments/secrets, Cashfree dashboard/webhooks, Cloudflare configuration or customer transactions. No live service configuration was changed.
