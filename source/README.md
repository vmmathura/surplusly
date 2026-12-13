# SURPLUSLY — Peer-to-Peer Surplus Exchange

**SURPLUSLY** (*Extra for You, Essential for Someone*) is a surplus food and utility redistribution platform built with **React, TypeScript, Vite, Tailwind CSS, Zod, and Supabase (PostgreSQL + PostGIS, Auth, RLS, Storage, Realtime, Edge Functions)**.

---

## Architecture Overview

- **Frontend:** React 18, TypeScript (`strict: true`), Vite 6, Tailwind CSS 3, React Router v6, Zod 4, Lucide Icons, `qrcode`, `html5-qrcode`.
- **Backend (Supabase):** PostgreSQL + PostGIS, Row Level Security (default deny across all tables), `SECURITY DEFINER` RPCs for atomic quantity reservation, hashed one-time QR verification, escrow/wallet ledgers, notifications, analytics, and Trust & Safety moderation.
- **Role-Based Access Control & Dual Roles:** Supports `donor`, `individual` receiver, `organization` receiver (`NGO`, `Orphanage`, `Old Age Home`, `Shelter Home`, `Charity`, `Ashram`, etc.), dual-role capability (`can_donate` + `can_receive` with `switch_active_role` between Donor Dashboard and Receiver Dashboard), and `admin`. Public signups strictly restrict privilege escalation and never self-verify organizations or assign `admin`.
- **Core Domain Invariants:**
  - **Food Always Free:** `food`, `bakery`, and `packaged_food` are enforced `pricing_type = 'free'` and `price_amount = 0` in UI, Zod validation, `CHECK` constraints, and DB triggers.
  - **Verification Gate & 15 km Matching:** Organization Receivers must complete manual Admin document review before claiming surplus items or viewing nearby `ST_DWithin(15 km)` alerts, while Individual Receivers and Dual-Role Donors acting as Receiver can request items from other donors while strictly blocked from requesting their own listings.
  - **PII Masking & Private Storage:** Street addresses and phone numbers mask until donor acceptance; KYC documents (`org-documents`) and report evidence (`report-evidence`) sit in private buckets served via short-lived signed URLs.
  - **Separate Financial Ledgers:** Non-food low-price sales (`non_food_payments` -> `sales_wallets` -> `payout_requests`) are strictly isolated from charitable money contributions (`charity_donations`), with escrow released only upon single-use QR pickup verification.

---

## Database Migrations (`supabase/migrations/`)

Apply migrations in numeric order inside your Supabase SQL Editor or via Supabase CLI (`supabase db push`):

1. `001_initial_schema.sql` — Core tables, PostGIS extensions, Food Always Free check constraint, auth signup trigger, private/public storage buckets, initial RLS.
2. `002_dashboard_read_policies.sql` — Scoped read RLS policies for Donor and Receiver dashboards.
3. `003_organization_verification.sql` — Organization verification statuses (`draft`, `pending`, `under_review`, `approved`, `rejected`), anti-self-verification trigger, Admin approval RPC.
4. `004_donations_and_discovery.sql` — Donation media RLS, publish/duplicate flagging RPC, PostGIS 15 km discovery RPC, matched org notifications.
5. `005_requests_and_acceptance.sql` — Receiver request submission, duplicate active request prevention, PII-masked detail RPC, atomic quantity-reserving `respond_donation_request`.
6. `006_pickup_and_qr_collection.sql` — `ready_for_pickup` transitions, SHA-256 hashed single-use QR & backup-code issuance, immutable `collections` ledger, atomic `verify_collection_qr` RPC.
7. `007_wallet_and_payments.sql` — `non_food_payments`, `payment_webhook_events`, immutable `financial_audit_logs`, Food Always Free payment triggers, escrow release inside `verify_collection_qr`, charity RPCs, withdrawal balance reservation, and admin payout/refund RPCs.
8. `008_notifications_and_communication.sql` — Normalized notification categories, `notification_preferences` (Security Alerts locked ON), `dedup_key` idempotency, domain event triggers, read RPCs, and Realtime publication.
9. `009_admin_analytics_trust_audit.sql` — Profile privilege escalation lock (`guard_profile_privileged_columns`), append-only `admin_audit_logs` immutability, `reports` RLS + duplicate guard, Admin moderation, user restrictions, and privacy-safe `get_admin_dashboard_overview`.
10. `010_dual_roles_and_org_receiver.sql` — Adds `can_donate`, `can_receive`, `receiver_type ('individual' | 'organization')`, `active_role`, `switch_active_role` RPC, expands `organizations.org_type` (`Charity`, `Ashram`), updates `handle_new_user()` for 4 signup paths (`donor`, `individual_receiver`, `organization_receiver`, `both`) while preserving strict Admin org-verification gates and preventing self-requests (`donor_id = auth.uid()`).
11. `011_fix_discovery_ambiguous_id.sql` — Standalone non-destructive RPC hotfix adding explicit `p` table alias (`FROM public.profiles p WHERE p.id = auth.uid()`) inside `get_available_donations_nearby()` and `get_donation_detail_safe()` to fix PL/pgSQL `42702` `id` ambiguity.

---

## Local Installation & Setup

1. **Install dependencies** (requires Node.js 20+ / npm 10+):
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your Supabase project URL and anon key:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   VITE_PAYMENT_PROVIDER=sandbox
   ```
3. **Run local dev server:**
   ```bash
   npm run dev
   ```

---

## Supabase, Edge Functions & Payment Configuration

### Edge Function Deployment
Two Edge Functions live under `supabase/functions/`:
- `create-payment-intent/index.ts` — Verifies user auth, derives item amounts server-side (rejecting free/food items), and returns live provider order data or explicit Sandbox Demo Mode metadata.
- `payment-webhook/index.ts` — Verifies HMAC-SHA256 webhook signatures and settles idempotent events via service-role `settle_payment_webhook`.

Deploy via Supabase CLI:
```bash
supabase functions deploy create-payment-intent
supabase functions deploy payment-webhook --no-verify-jwt
```

### Payment Provider Secrets
When switching from **Sandbox Demo Mode** (`VITE_PAYMENT_PROVIDER=sandbox`, zero real money transferred) to a live gateway (`razorpay` or `stripe`), configure these secrets strictly in **Supabase Edge Function Secrets** (never in client `VITE_*` variables):
- `PAYMENT_PROVIDER` (`razorpay` or `stripe`)
- `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` (or `STRIPE_SECRET_KEY`)
- `PAYMENT_WEBHOOK_SECRET` (used by `payment-webhook` HMAC-SHA256 verification)

### Admin Provisioning
Public registration strictly restricts users to `donor` or `receiver`. To promote an initial Admin account safely, run a privileged SQL statement in the Supabase SQL Editor (where `auth.uid()` is null, bypassing client restrictions):
```sql
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'admin@yourdomain.com';
```

---

## Testing & Verification Commands

- **TypeScript typecheck:**
  ```bash
  npm run typecheck
  ```
- **Unit & component test suite (Vitest + Testing Library):**
  ```bash
  npm test
  ```
- **Production build (`tsc -b && vite build`):**
  ```bash
  npm run build
  ```

---

## Known Limitations
- **Live Backend Verification:** Without configured `.env.local` keys and applied migrations `001`–`011`, interactive flows require a live Supabase project for end-to-end execution; automated tests run with mocked Supabase client responses.
- **Email / SMS Channels:** In-app notifications and Postgres Realtime updates are implemented; transactional email/SMS alerts require integrating an external mail/SMS provider.
- **Payment Processing:** Unconfigured payment secrets default to clearly badged **Sandbox Demo Mode** (no real card or UPI money is charged or settled).
- **Remaining Post-Core Features:** Items deferred outside the Stages 1–11 scope (e.g., `/saved` bookmarks UI, downloadable PDF impact certificates, mutual post-collection reviews UI, FAQ/support tickets `/help`) are documented as unimplemented future extensions.
