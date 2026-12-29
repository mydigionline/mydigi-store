# Qikink integration — MYDIGI Store

## What this implements

- Per-variant, exact Qikink Store SKU mapping in the admin dashboard.
- A server-side Edge Function that submits a verified, paid MYDIGI order to Qikink.
- Qikink credentials stay in Supabase Edge Function secrets; they are never sent to the browser.
- Duplicate-dispatch protection: the order is claimed before the external request. Ambiguous responses are marked `needs_review` and are not automatically retried because a second request can create a second print job.

## Product setup

Qikink's own getting-started guide says custom websites can use Open API, and that custom-site products/mockups are added manually. Create and save your designed products in Qikink first. Find each exact Store SKU in Qikink Dashboard → Products → SKU Descriptions, then map every MYDIGI variant in Admin → Qikink SKU mapping. Use one variant label per colour/size combination, e.g. `Black / XL`. Qikink's SKU is case-sensitive.

This first version maps products; it does not import Qikink's catalogue automatically. The public documentation available for this integration does not establish a supported product-catalogue listing endpoint.

## Apply and configure

1. Review and apply `supabase/qikink-v1-migration.sql` after the admin and Cashfree migrations.
2. Deploy `supabase/functions/qikink-submit-order`.
3. Keep `verify_jwt = true` for this function.
4. Set Edge Function secrets:
   - `QIKINK_CLIENT_ID`
   - `QIKINK_CLIENT_SECRET`
   - `QIKINK_ENV=sandbox`
5. Keep Qikink in sandbox while testing. Sandbox and live products are separate. Do not switch to `live` until Qikink has enabled live access and all SKU mappings have been checked.
6. The admin UI mapping panel appears after the product list. Add a variant name and exact SKU for every Qikink product option.

## Dispatch flow and limitations

- Admin dispatch is permitted only for an order whose Cashfree payment status is `paid`.
- The current COD flow is only a WhatsApp eligibility enquiry and does not create a MYDIGI order; therefore it is not submitted to Qikink.
- The Qikink request uses `POST /api/token` and `POST /api/order/create`, with the `ClientId` and `Accesstoken` headers.
- Orders are sent as `Prepaid`; Qikink shipping is selected.
- Qikink has no documented webhook in the material reviewed. This version does not sync tracking automatically and does not import the Qikink product catalogue.
- If a request times out or its result cannot be saved, the order is marked `needs_review`. Check Qikink's dashboard before any manual follow-up; do not blindly retry.
- The Qikink API payload and auth conventions should be confirmed against the current Custom API documentation/account before first sandbox dispatch.

## Not deployed or tested

No SQL has been run against Supabase, no Edge Function deployed, no Qikink credentials added, and no supplier order sent. Sandbox end-to-end tests are required before live use.
