# LaunchOrbit

LaunchOrbit is a Next.js startup discovery platform with free, moderated daily listings and a paid leaderboard. Paid placements rank by **verified eligible captured amount**, descending; the earliest verified capture wins a tie. Refunded, disputed, failed, pending, canceled, suspended, and expired activity does not rank.

## Stack

- Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui-style accessible primitives and Lucide icons
- Supabase PostgreSQL, Auth, Storage, Row Level Security and Realtime
- Razorpay Orders and Standard Checkout with signature-verified payment responses and webhooks
- Zod request validation and persistent database-backed rate limits

## Local Setup

Prerequisites: Node.js 20.9+, npm, a Supabase project, and a Razorpay account (available in India, Malaysia, Singapore, and the United States; supported methods/currencies vary by account and region). No real startup or payment records are seeded. With no Supabase credentials in development, clearly labeled illustrative demo cards are shown; production never uses those demo records.

1. Install packages and create a local environment file:

   ```powershell
   npm install
   Copy-Item .env.example .env.local
   ```

2. Create a Supabase project. Copy its Project URL, anon key, and service-role key into `.env.local`. Keep `SUPABASE_SERVICE_ROLE_KEY`, the Razorpay Key Secret, and webhook secret server-only. Configure Supabase Auth email/password and the site URLs (`http://127.0.0.1:3000` locally and your canonical production origin after deployment).

3. Apply the migration from the Supabase SQL Editor or Supabase CLI:

   ```powershell
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```

   The migrations create the schema, constraints, RLS policies, public leaderboard view, a public logo bucket, realtime signal, rate limit RPC, and initial INR 25.00 / 7-day rule. The Razorpay migration supports upgrading a database created with the earlier Stripe schema. Review migrations in a staging project before production.

4. Configure Razorpay Test Mode. In the Razorpay Dashboard, switch to **Test Mode**, open **Account & Settings → API Keys**, generate a test key pair, and copy the **Key ID** and **Key Secret** into `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env.local`. The Key ID is returned to the browser for Checkout; the Key Secret stays server-only.

   Create a webhook in **Account & Settings → Webhooks**. Set its URL to a publicly reachable HTTPS deployment (Razorpay does not deliver webhooks to localhost), choose a separate webhook secret, and save that secret as `RAZORPAY_WEBHOOK_SECRET`. Subscribe to `payment.captured`, `payment.failed`, `refund.processed`, and `payment.dispute.created`. Set an alert email and keep the secret private. If you have not deployed yet, first test the Checkout callback locally; use a public staging deployment to test webhook delivery. Razorpay documents `zrok` as a localhost tunnel option, but any tunnel used must be public and accepted by Razorpay.

5. Set `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000` and start the app:

   ```powershell
   npm run dev
   ```

   Open `http://127.0.0.1:3000`. To hide local demo cards, set `LAUNCHORBIT_DEMO_MODE=false`; no demo data is inserted into the database.

6. To test Razorpay payments, sign in, submit and approve a startup, then start a promotion from `/dashboard`. Razorpay Checkout opens with your Test Mode key. Use the test payment details shown in Razorpay's official [test integration guide](https://razorpay.com/docs/payments/server-integration/nodejs/integration-steps/#2-test-integration). The app verifies the Checkout HMAC and fetches the payment from Razorpay before updating ranking; your webhook listener/deployment independently processes capture, refund and dispute changes.

## Production Build

```powershell
npm run lint
npm run typecheck
npm run build
npm run start
```

Deploy to a Node-compatible Next.js host (for example Vercel) with all environment variables configured. Set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS origin; mutation endpoints fail closed when it is absent. Configure Supabase Auth redirect URLs and a Razorpay webhook at `https://YOUR_DOMAIN/api/webhooks/razorpay` for that same origin. In Razorpay Live Mode, generate a separate live Key ID/Key Secret pair and configure a live webhook secret. Keep Test and Live credentials separate. Razorpay must activate your account and supported payment methods before real charges can be accepted.

## First Admin

Create a founder account through `/login?mode=signup`, then promote the account from the Supabase SQL Editor after verifying the email:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'admin@example.com');
```

The role is stored in the protected `profiles` table, not user-editable metadata. Admin routes check the authenticated profile server-side. Do not expose the service-role key to the browser or grant it to a client.

## Product Flows

- Free listing: authenticated founders submit an HTTPS website and product details; listings start pending. Admin approval publishes them into the selected date collection. Editing an approved listing returns it to review.
- Paid placement: founders may start a promotion only for an approved startup they own. The server reads the current promotion rule, creates the pending campaign/payment, and creates a Razorpay Order. The browser opens Razorpay Checkout using the public Key ID and that server-created order.
- Verification: the Checkout response signature is verified server-side with the Razorpay Key Secret, then the server fetches the payment from Razorpay and compares order, captured amount, currency, and status before recording through a row-locked SQL function. Raw-body Razorpay webhook signatures are independently verified with `RAZORPAY_WEBHOOK_SECRET`; event IDs are deduplicated. A browser callback or redirect alone cannot change ranking.
- Ranking: `public_campaign_leaderboard` sums only eligible captured amounts for approved startups with active, unexpired campaigns in the configured board currency. It sorts by amount descending, earliest verified payment ascending, then campaign UUID for a stable final tie-break.
- Live updates: payment/startup/campaign changes bump a public revision-only signal. Supabase Realtime broadcasts that signal; the homepage reloads the safe public view. A 30-second fallback updates expiry-based ranking without a database write.
- Refunds/disputes: the admin action calls Razorpay; only verified provider webhook events change eligibility. Refunds and disputes immediately remove the payment from the computed leaderboard.
- Analytics: first-party product views (session-deduplicated) and outbound clicks are persisted for approved listings. Founder dashboard numbers are actual last-seven-day events, not estimates.

## Pages

`/` home and live leaderboard · `/launches` date-based launch collections · `/explore` search/categories · `/startups/[slug]` product detail · `/submit` free submission and edit · `/pricing` promotion rules · `/login` founder auth · `/dashboard` founder workspace · `/admin` admin workspace.

## Operations and Security

- Do not seed or manually mark payments captured. Only the server-verified Razorpay payment/database capture path may set payment eligibility.
- RLS protects data access. Public reads use the anon key; privileged server-only work uses the service-role key.
- Persistent rate limits use `consume_rate_limit`; verify your hosting platform supplies trusted client IP headers. Add edge/WAF protection for high-volume deployments.
- Logo uploads accept PNG/JPEG/WebP only, check file signatures and are limited to 2 MB. Avoid SVG script payloads.
- Admin API mutations require an authenticated admin, a same-origin `Origin`, and a rate limit.
- The app sets content-type, referrer, framing, permissions, and HSTS headers. Serve the production site over HTTPS and terminate TLS at a trusted host.
- Configure Supabase backups, database monitoring, Razorpay webhook alerts, log retention, email confirmation, and a privacy/terms/refund policy before public launch.
- The ranking view computes on demand. If the board grows substantially, replace it with a transactionally refreshed aggregate/materialized projection while retaining the same eligibility rules.
- The default currency is INR and provider is Razorpay. Razorpay availability, supported currencies, methods and onboarding vary by country/account; check eligibility, tax/VAT obligations, and payment/refund regulations for your business before going live.

## Current Scope

The application and schema are ready to configure, but production operation requires real Supabase/Razorpay credentials, applied migrations, Auth settings, public webhook registration, a verified admin, and legally reviewed business policies. Until those external services are configured, paid campaigns cannot be purchased and no real payments or analytics are displayed.
