# SURPLUSLY — Build Progress & Stage Tracker

> **Rule:** Update this document only after implementing and verifying a stage. Never mark a stage `[x]` unless all listed deliverables and tests have been executed and observed passing.

## Status Legend
- `[ ]` Not Started
- `[~]` In Progress
- `[x]` Completed & Verified

---

## Stage Roadmap

### Stage 0: Project Documentation & Architecture Spec
- [x] Inspect workspace (`c:\Users\notno\OneDrive\Desktop\surplusly` — empty prior to docs)
- [x] Create `docs/PROJECT_SPEC.md` preserving all Surplusly requirements, 9 categories, workflows, UI reference design system, and backend/security architecture
- [x] Create `docs/BUILD_PROGRESS.md`
- [x] Create `AGENTS.md`
- **Status:** Completed — awaiting user approval to begin Stage 1.

---

### Stage 1: Project Scaffold, Design System & Supabase Core Setup
- [x] Initialize Vite + React + TypeScript + Tailwind CSS project (`package.json`, `vite.config.ts`, `tsconfig*.json`, `tailwind.config.ts`, `postcss.config.js`)
- [x] Configure design tokens, typography, Surplusly SVG logo/brand assets, and reusable UI primitives matching reference designs (`src/styles/tokens.ts`, `src/components/brand/*`, `src/components/ui/*`)
- [x] Set up React Router and reusable application layouts (`src/App.tsx`, `src/components/layout/PublicLayout.tsx`, `src/components/layout/WorkspaceLayout.tsx`, `src/components/layout/PublicNavbar.tsx`, `src/components/layout/Footer.tsx`)
- [x] Set up Supabase client, typed database types, environment config (`.env.example`), and Supabase SQL migrations (`supabase/migrations/001_initial_schema.sql`: all 19 core tables, PostGIS, food-always-free & quantity constraints, signup trigger, role-escalation protection, RLS policies, and private/public Storage buckets)

---

### Stage 2 (Current Prompt Stage): Foundation & UI
- [x] Configure React, TypeScript (`strict: true`), Vite, and Tailwind CSS with minimal dependencies (`react`, `react-dom`, `react-router-dom`, `lucide-react`)
- [x] Establish Surplusly design system (`#0F2942`, `#0277BD`, `#0070C9`, `#00A88F`, `#F4F8FB`, `#E2ECF5`, `#E6F7F4`) and brand SVG assets (`SurpluslyLogo`, `HeroIllustration`)
- [x] Build reusable UI components (`Button`, `Card`, `Input`, `Badge`, `Modal`, `SectionHeader`) and layouts (`PublicLayout`, `WorkspaceLayout`, `PublicNavbar`, `Footer`)
- [x] Build responsive Landing Page (`src/pages/LandingPage.tsx`) with Hero, About, 9-category preview with filter/search, How It Works, Donor & Receiver benefits, Trust & Verification section, Contact callout, and Footer
- [x] Verify TypeScript (`tsc --noEmit`), Vite build (`vite build`), and live browser responsiveness across Desktop (`1280×800`), Tablet (`768×1024`), and Mobile (`375×812`) with 0 console/network errors
- **Status:** Completed — awaiting user approval for next stage (Supabase Setup & Authentication).

---

### Stage 3 (Completed): Authentication, RBAC & Profile / Account Settings
- [x] Implement Split-Screen Sign-In, Create Account, Forgot Password, and Reset Password pages (matching UI reference #1) with Email/Password, Google OAuth, and role selection (`donor` vs `receiver`; `admin` strictly excluded from self-signup)
- [x] Implement `AuthContext`, `ProtectedRoute` / `GuestOnlyRoute` role & verification gates, and suspended-user handling (`src/contexts/AuthContext.tsx`, `src/components/auth/ProtectedRoute.tsx`)
- [x] Build authenticated shell (`AppNavbar`, `AppLayout`), role-aware `/dashboard`, `/admin` directory, and Profile & Account Settings (`/profile`, `/settings`) with avatar upload, location/radius, notification preferences, and password update
- [x] Verify: `tsc --noEmit`, `vitest run` (11/11 tests), `vite build`, and live browser checks (`/`, `/login`, `/register`, `/forgot-password`, `/dashboard` & `/admin` redirects)
- **Status:** Completed — live Supabase signup/login persistence activates once `.env.local` keys and `supabase/migrations/001_initial_schema.sql` are applied to your Supabase project. Waiting for user approval for Stage 4.

---

### Stage 4 (Completed): Donor and Receiver Dashboards
- [x] Added safe read RLS policies (`supabase/migrations/002_dashboard_read_policies.sql`) for `donations` (owner/admin) and `donation_requests` (requester/owning donor/admin) and extended `src/types/database.ts`
- [x] Created `src/lib/dashboardService.ts` (`fetchDonorDashboardData`, `fetchReceiverDashboardData`) querying real Supabase tables (`donations`, `donation_requests`, `sales_wallets`, `charity_donations`, `notifications`, `saved_items`, `activity_logs`) with zero fake statistics
- [x] Built role-specific responsive dashboards (`DonorDashboard.tsx`, `ReceiverDashboard.tsx`, `DashboardShared.tsx`) with profile/verification summaries, real stats grids, quick actions, listings/requests, notifications, and activity timeline, wired into `DashboardPage.tsx` and `AppLayout.tsx`
- [x] Verify: `tsc --noEmit`, `vitest run` (`14/14` tests across `auth.test.tsx` & `dashboard.test.tsx`), `vite build`
- **Status:** Completed — waiting for user approval for the next stage.

---

### Stage 5 (Completed): Organization Registration & Manual Document Verification
- [x] Added migration `supabase/migrations/003_organization_verification.sql`: `under_review` status & timestamps (`submitted_at`, `reviewed_at`), PostGIS location sync + anti-self-verification trigger (`enforce_organization_verification_rules`), `org-documents` owner update/delete RLS policies, and `admin_review_organization` `SECURITY DEFINER` RPC
- [x] Created `organizationSchemas.ts`, `organizationService.ts` (private `org-documents` uploads with progress, short-lived signed URLs, draft/submit/resubmit, admin queue & RPC review), and `VerificationGateNotice.tsx`
- [x] Built `OrganizationVerificationPage.tsx` (`/organization/verification`, matching UI reference #3), `OrganizationStatusPage.tsx` (`/organization/status`), and Admin verification queue in `AdminPage.tsx` (`Pending`/`Under Review`/`Verified`/`Rejected`, signed doc preview, mandatory rejection reason), wired into `App.tsx`, `AppLayout.tsx`, `AppNavbar.tsx`, and `ReceiverDashboard.tsx`
- [x] Added `src/test/organization.test.tsx` (9 tests covering schema, file size/MIME limits, verification gate, no auto-verify on upload, rejection resubmission, status timeline, and admin review permissions)
- [x] Verify: `npm.cmd run typecheck`, `npm.cmd test` (`23/23` passed), `npm.cmd run build`
- **Status:** Completed — live Supabase storage/RPC calls require `.env.local` keys and applying migrations `001`–`003` to Supabase. Waiting for user approval before Stage 6.

---

### Stage 6 (Completed): Donation Creation & Management
- [x] Added migration `supabase/migrations/004_donations_and_discovery.sql`: `donations` & `donation_media` RLS policies, `donation-media` storage policies, `enforce_donation_integrity()` trigger (PostGIS sync, Food Always Free invariant, expiry & status-lock guards), `publish_donation_listing(p_donation_id)` RPC (duplicate flagging + 15 km verified org match notifications), and `get_available_donations_nearby(...)` RPC (safe masked fields + 15 km verified org filter)
- [x] Built `donationSchemas.ts` (all 9 categories, Food Always Free enforcement, media MIME/size validation, deadline & quantity checks, 8 Donor status derivations) and `donationService.ts` (drafts, publishing, `donation-media` uploads/deletes, cancel, availability toggle, 15 km nearby query)
- [x] Built `CategorySpecificFields.tsx`, 4-step `CreateDonationPage.tsx` (`/donate/new`, `/donate/:id/edit`), `MyDonationsPage.tsx` (`/donations` with 8 statuses, search, category/status filters, edit/cancel/availability controls), and `NearbyDonationsPage.tsx` (`/discover` with masked address & verified org gate), wired into `App.tsx`, `AppLayout.tsx`, `AppNavbar.tsx`, `DonorDashboard.tsx`, and `ReceiverDashboard.tsx`
- [x] Added `src/test/donations.test.tsx` (8 tests covering all 9 categories, food-always-free locks, quantity/deadline/media rules, draft save, status derivation, cancel, access control, masked discovery, and error handling)
- [x] Verify: `npm.cmd run typecheck`, `npm.cmd test` (`31/31` passed), `npm.cmd run build`
- **Status:** Completed — live Supabase storage/RPC calls require `.env.local` keys and applying migrations `001`–`004` to Supabase. Interactive desktop/mobile browser check on `localhost:5176` timed out waiting for browser origin permission (not claimed as run). Waiting for user approval before Stage 7.

---

### Stage 7 (Completed): Receiver Requests & Donation Acceptance
- [x] Added migration `supabase/migrations/005_requests_and_acceptance.sql`: `beneficiary_count`, `purpose`, `responded_at` columns, `uniq_active_request_per_receiver` partial unique index, `get_donation_detail_safe` (masks address/phone until accepted), `create_donation_request` (verified org gate + `FOR UPDATE` lock + duplicate guard), `respond_donation_request` (donor-only + atomic quantity reservation + QR token provisioning), `cancel_donation_request` (releases reserved quantity if accepted), `get_donor_incoming_requests`, and `get_receiver_my_requests`
- [x] Built `requestSchemas.ts`, `requestService.ts`, `DonationDetailPage.tsx` (`/discover/:id` with confirmation modal & duplicate guard), `IncomingRequestsPage.tsx` (`/requests/incoming` with Accept/Reject & mandatory rejection reason), and `MyRequestsPage.tsx` (`/requests` with masked vs unlocked pickup details & cancel), wired into `App.tsx`, `AppLayout.tsx`, `AppNavbar.tsx`, `NearbyDonationsPage.tsx`, `DonorDashboard.tsx`, and `ReceiverDashboard.tsx`
- [x] Added `src/test/requests.test.tsx` (7 tests covering request/rejection validation, verified org gate, duplicate active request prevention, confirmation modal, PII masking before acceptance, donor accept/reject concurrency errors, and role isolation)
- [x] Verify: `npm.cmd run typecheck`, `npm.cmd test` (`38/38` passed), `npm.cmd run build`
- **Status:** Completed — live Supabase RPCs require `.env.local` keys and applying migrations `001`–`005` to Supabase. Waiting for user approval before Stage 8.

---

### Stage 8 (Completed): Pickup Coordination & One-Time QR Collection Verification
- [x] Installed `qrcode`, `html5-qrcode`, and `@types/qrcode` for single-use QR generation and camera scanning
- [x] Added migration `supabase/migrations/006_pickup_and_qr_collection.sql`: added `ready_for_pickup` status, `ready_for_pickup_at`, `collected_by`, `backup_code_hash`, `revoked_at`, immutable `collections` table (`UNIQUE (request_id)`, `UNIQUE (qr_token_id)` + RLS), updated Stage 7 RPCs (`get_donation_detail_safe`, `get_receiver_my_requests`, `cancel_donation_request`, `get_donor_incoming_requests`), and implemented `mark_pickup_ready_and_issue_qr`, `verify_collection_qr` (`FOR UPDATE` row locks + `used_at IS NULL` + verified org guard + single notification per role), and `get_collection_history` RPCs
- [x] Added `src/lib/collectionService.ts`, `DonorPickupQrModal.tsx`, `QrScannerPage.tsx` (`/pickup/scan` with camera scanner + manual fallback + classified server error handling + verified org gate), and `CollectionHistoryPage.tsx` (`/collections` with search & category filters), wired into `App.tsx`, `AppLayout.tsx`, `AppNavbar.tsx`, `IncomingRequestsPage.tsx`, `MyRequestsPage.tsx`, `DonorDashboard.tsx`, `ReceiverDashboard.tsx`, `dashboardService.ts`, and `donationSchemas.ts`
- [x] Added `src/test/collections.test.tsx` (12 tests covering ready-for-pickup & QR pass display, receiver pickup instructions unlock, unverified org block, camera permission fallback & manual verification, expired/invalid/revoked/already-used/wrong-org error classification, concurrent submit lock, collection history filtering/empty/error states, and donor route isolation)
- [x] Verify: `npm.cmd run typecheck`, `npm.cmd test` (`50/50` passed across 6 files), `npm.cmd run build`
- **Status:** Completed — live Supabase RPCs & real camera QR scan require configured `.env.local` keys and applying migrations `001`–`006` to Supabase; desktop/mobile browser layout testing was not run in this environment (prior localhost origin permission limitation). Waiting for user approval before Stage 9.

---

### Stage 9 (Completed): Non-Food Sales Wallet, Payments, Charity & Withdrawals
- [x] Added migration `supabase/migrations/007_wallet_and_payments.sql`: `non_food_payments` (partial unique `status = 'succeeded'` guard), `payment_webhook_events`, immutable `financial_audit_logs`, Food Always Free triggers on `donation_requests`/`wallet_transactions`/`non_food_payments`, updated `verify_collection_qr` to release non-food `'low_price'` escrow strictly on verified QR collection, plus atomic RPCs (`get_payable_non_food_requests`, `initiate_non_food_payment`, `get_verified_charity_causes`, `create_charity_contribution`, `request_wallet_withdrawal`, `admin_process_withdrawal`, `admin_refund_non_food_payment`, and service-role-only `settle_payment_webhook`)
- [x] Added Supabase Edge Functions (`supabase/functions/create-payment-intent/index.ts`, `supabase/functions/payment-webhook/index.ts`) for server-side amount verification, HMAC-SHA256 webhook verification, and explicit Sandbox Demo Mode when gateway secrets are absent; updated `.env.example`
- [x] Added `src/lib/validation/walletSchemas.ts`, `src/lib/walletService.ts`, `NonFoodCheckoutModal.tsx`, `WalletPage.tsx` (`/wallet`), `TransactionHistoryPage.tsx` (`/wallet/transactions`), `CharityContributionsPage.tsx` (`/charity` with separate ledger & receipt downloads strictly on succeeded payments), `WithdrawalPage.tsx` (`/wallet/withdraw` with masked destinations & balance reservation), and `AdminPaymentsPanel.tsx` in `AdminPage.tsx`; wired into `App.tsx`, `AppLayout.tsx`, `AppNavbar.tsx`, `DonorDashboard.tsx`, `ReceiverDashboard.tsx`, and `MyRequestsPage.tsx`
- [x] Added `src/test/wallet.test.tsx` (9 tests covering Food Always Free enforcement, HMAC-SHA256 webhook verification, withdrawal balance/IFSC & admin validation, non-food escrow checkout success/failure/idempotency, transaction history filters/error handling, charity ledger separation & receipt gating, withdrawal submission, and admin financial permissions/RBAC)
- [x] Verify: `npm.cmd run typecheck`, `npm.cmd test` (`59/59` passed across 7 files), `npm.cmd run build`
- **Status:** Completed — operates in explicit Sandbox Demo Mode until live Supabase credentials (`.env.local`), migrations `001`–`007`, and Edge Function secrets (`PAYMENT_PROVIDER`, `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` or `STRIPE_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET`) are deployed; browser viewport check not run in this session. Waiting for user approval before Stage 10.

---

### Stage 10 (Completed): Notifications & Communication
- [x] Added migration `supabase/migrations/008_notifications_and_communication.sql`: extended `notifications` (`category`, `read_at`, `action_url`, `dedup_key` partial unique index, user/unread/category indexes), added `notification_preferences` table (`security_enabled = TRUE` constraint + RLS), guarded read-only updates, added server-side preference/Food-Always-Free normalization trigger (`normalize_and_filter_notification`), event triggers (`on_donation_status_notify`, `on_request_cancelled_notify`, `on_organization_submitted_notify`, `on_non_food_payment_notify`, `on_payout_requested_notify`, `on_profile_security_notify`), RPCs (`mark_notification_read`, `mark_all_notifications_read`, `get_my_notification_preferences`, `upsert_notification_preferences`, `dispatch_expiring_soon_notifications`), and Realtime publication setup
- [x] Added `src/lib/notificationService.ts` (category classifier, role route resolver, Food Always Free notification filter, deduplicator, and Supabase RPC wrappers) and `src/contexts/NotificationContext.tsx` (Realtime `postgres_changes` subscription + 30s fallback polling + offline/error handling with unmount cleanup)
- [x] Built `src/components/notifications/NotificationBell.tsx` and `src/pages/app/NotificationsPage.tsx` (`/notifications`), updated `SettingsPage.tsx` (all 6 Stage 10 categories with locked `Security Alerts` + honest in-app delivery notice), `App.tsx`, `AppLayout.tsx`, and `AppNavbar.tsx`
- [x] Added `src/test/notifications.test.tsx` (6 tests covering event-to-category/route mapping, Food Always Free restriction, `dedup_key` deduplication, user-scoped bell & `/notifications` read/unread/mark-all-read/navigation sync, Realtime subscription + offline handling + cleanup, error retry, and `SettingsPage` preference persistence)
- [x] Verify: `npm.cmd run typecheck`, `npm.cmd test` (`65/65` passed across 8 files), `npm.cmd run build`
- **Status:** Completed — live Supabase Realtime events, triggers, and preference persistence require configured `.env.local` keys and applying migrations `001`–`008` to Supabase. Email/SMS external channels remain unconfigured (in-app notifications implemented). Waiting for user approval before Stage 11.

---

### Stage 11 (Completed): Admin, Analytics, Trust & Safety, Security Audit & Final Polish
- [x] Added migration `supabase/migrations/009_admin_analytics_trust_audit.sql`: added `guard_profile_privileged_columns` trigger (blocking non-admin self-escalation on `role`, `is_suspended`, `trust_score`, `phone_verified`), `prevent_admin_audit_mutation` trigger (enforcing append-only `admin_audit_logs`), `reports` RLS + duplicate open-report index (`uniq_open_report_per_target`), `submit_safety_report` (with self-report prevention & private `report-evidence` folder validation), `get_admin_reports_queue` (masked `reporter_alias`), `admin_resolve_report`, `admin_set_user_restriction`, `get_admin_moderation_donations`, `admin_moderate_donation`, and privacy-safe `get_admin_dashboard_overview`
- [x] Built `src/lib/adminService.ts`, `src/components/reports/ReportModal.tsx` (wired into `DonationDetailPage.tsx`), `src/components/admin/AdminOverviewAnalytics.tsx` (date window filters + real database metrics & charts + zero-PII city breakdown), `src/components/admin/AdminModerationAndReports.tsx` (donation moderation, reports queue with private signed evidence URLs, immutable audit trail), updated `AdminPage.tsx` (user suspension controls + full 7-tab Admin console) and polished `AppNavbar.tsx` top pill responsiveness
- [x] Added `src/test/adminTrust.test.tsx` (5 tests covering evidence file validation & private report submission, database analytics metrics & date filters, masked admin reports review & resolution notes, donation moderation, user restriction, action history, and non-admin `/admin` block)
- [x] Updated `README.md`, `docs/PROJECT_SPEC.md`, `docs/BUILD_PROGRESS.md`, and `.env.example`
- [x] Verify: `npm.cmd run typecheck` (`0` errors), `npm.cmd test` (`70/70` passed across 9 files), `npm.cmd run build` (`tsc -b && vite build` clean)
- **Status:** Final planned stage completed — live Supabase database, Realtime, storage uploads, and gateway webhooks remain pending `.env.local` and migrations `001`–`009` deployment.

---

### Deferred Optional Extensions (Outside Completed Scope)
- Saved Items (`/saved`), Account Activity Timeline page (`/activity`), Downloadable Impact Certificates (`/impact`), Mutual Reviews UI, and Help Centre / Support Tickets (`/help`) were not part of Stages 1–11 implementation and remain unimplemented future modules.

---

## Verification & Changelog Log

| Date | Stage | Summary | Checks Run | Result |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-12 | Stage 0 | Created `docs/PROJECT_SPEC.md`, `docs/BUILD_PROGRESS.md`, and `AGENTS.md` after inspecting empty workspace and 4 UI reference images. | Workspace inspection | Complete |
| 2026-12-12 | Stage 2 (Foundation & UI) | Scaffolded React + TypeScript + Vite + Tailwind CSS project, Surplusly design tokens & SVG logo/hero assets, reusable UI kit, layouts, and responsive landing page (`LandingPage.tsx`). Fixed tablet navbar wrap & hero box badge SVG alignment. | `npm.cmd run typecheck` (`tsc --noEmit`), `npm.cmd run build` (`tsc -b && vite build`), live browser tests at `1280×800`, `768×1024`, `375×812` | Pass (0 errors) |
| 2026-12-12 | Stage 3 (Auth, Roles & DB) | Added Supabase schema migration (`001_initial_schema.sql`), `.env.example`, typed `Database`/`supabase` client, `AuthContext`, Zod schemas, Split-screen Auth UI (`/login`, `/register`, `/forgot-password`, `/reset-password`), RBAC route guards, `/dashboard`, `/profile`, `/settings`, `/admin`, and Vitest suite. | `npm.cmd run typecheck`, `npm.cmd test` (11/11 passed), `npm.cmd run build`, browser verification on `http://localhost:5175/` | Pass (0 errors; live Supabase network calls pending `.env.local` keys) |
| 2026-12-12 | Stage 4 (Donor & Receiver Dashboards) | Added `002_dashboard_read_policies.sql`, `dashboardService.ts`, `DashboardShared.tsx`, `DonorDashboard.tsx`, `ReceiverDashboard.tsx`, updated `DashboardPage.tsx` & `AppLayout.tsx`, and added `dashboard.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (14/14 passed), `npm.cmd run build` | Pass (0 errors) |
| 2026-12-12 | Stage 5 (Org Registration & Verification) | Added `003_organization_verification.sql`, `organizationSchemas.ts`, `organizationService.ts`, `VerificationGateNotice.tsx`, `OrganizationVerificationPage.tsx`, `OrganizationStatusPage.tsx`, Admin verification queue in `AdminPage.tsx`, and `organization.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (23/23 passed), `npm.cmd run build` | Pass (0 errors; live Supabase calls pending `.env.local` & migrations `001`–`003`) |
| 2026-12-12 | Stage 6 (Donation Creation & Management) | Added `004_donations_and_discovery.sql`, `donationSchemas.ts`, `donationService.ts`, `CategorySpecificFields.tsx`, `CreateDonationPage.tsx`, `MyDonationsPage.tsx`, `NearbyDonationsPage.tsx`, updated dashboards/nav/routes, and added `donations.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (31/31 passed), `npm.cmd run build` | Pass (0 errors; live Supabase & browser permission check pending) |
| 2026-12-12 | Stage 7 (Receiver Requests & Acceptance) | Added `005_requests_and_acceptance.sql` (atomic RPCs + PII masking + duplicate guard), `requestSchemas.ts`, `requestService.ts`, `DonationDetailPage.tsx`, `IncomingRequestsPage.tsx`, `MyRequestsPage.tsx`, updated nav/dashboards/routes, and added `requests.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (38/38 passed), `npm.cmd run build` | Pass (0 errors; live Supabase RPCs pending `.env.local` & migrations `001`–`005`) |
| 2026-12-12 | Stage 8 (Pickup & QR Collection Verification) | Added `006_pickup_and_qr_collection.sql` (`ready_for_pickup`, `collections` table, hashed single-use QR issuance & atomic `verify_collection_qr` RPC), `collectionService.ts`, `DonorPickupQrModal.tsx`, `QrScannerPage.tsx` (`/pickup/scan`), `CollectionHistoryPage.tsx` (`/collections`), updated requests/dashboards/nav/routes, and added `collections.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (50/50 passed across 6 files), `npm.cmd run build` | Pass (0 errors; live Supabase RPCs & camera browser scan pending `.env.local` & migrations `001`–`006`) |
| 2026-12-12 | Stage 9 (Wallet & Payments) | Added `007_wallet_and_payments.sql`, Edge Functions (`create-payment-intent`, `payment-webhook`), `walletSchemas.ts`, `walletService.ts`, `NonFoodCheckoutModal.tsx`, `WalletPage.tsx`, `TransactionHistoryPage.tsx`, `CharityContributionsPage.tsx`, `WithdrawalPage.tsx`, `AdminPaymentsPanel.tsx`, updated nav/routes/dashboards/`MyRequestsPage`, and `wallet.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (59/59 passed across 7 files), `npm.cmd run build` | Pass (0 errors; live DB & gateway secrets pending `.env.local` / Edge Function deployment) |
| 2026-12-12 | Stage 10 (Notifications & Communication) | Added `008_notifications_and_communication.sql` (notification categories, dedup index, `notification_preferences`, event triggers & Realtime setup), `notificationService.ts`, `NotificationContext.tsx`, `NotificationBell.tsx`, `NotificationsPage.tsx` (`/notifications`), updated `SettingsPage.tsx`, `AppLayout.tsx`, `AppNavbar.tsx`, `App.tsx`, and `notifications.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (65/65 passed across 8 files), `npm.cmd run build` | Pass (0 errors; live Realtime & triggers pending `.env.local` & migrations `001`–`008`; email/SMS unconfigured) |
| 2026-12-12 | Stage 11 (Admin, Analytics, Trust & Final Audit) | Added `009_admin_analytics_trust_audit.sql` (profile privilege guard, immutable `admin_audit_logs`, `reports` RLS & masked queue, moderation, user restrictions & analytics overview RPC), `adminService.ts`, `ReportModal.tsx`, `AdminOverviewAnalytics.tsx`, `AdminModerationAndReports.tsx`, updated `AdminPage.tsx`, `DonationDetailPage.tsx`, `AppNavbar.tsx`, docs (`README.md`, `PROJECT_SPEC.md`, `.env.example`), and `adminTrust.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (70/70 passed across 9 files), `npm.cmd run build` | Pass (0 errors; live DB & browser E2E pending `.env.local` & migrations `001`–`009`) |
| 2026-12-13 | Dual Roles, Individual/Organization Receivers & Brand Redesign | Added `010_dual_roles_and_org_receiver.sql` (`can_donate`, `can_receive`, `receiver_type`, `active_role`, `switch_active_role`, updated `handle_new_user()`, updated discovery/request/QR RPCs preserving org gate & blocking self-requests, added `Charity`/`Ashram`), created `roleUtils.ts`, updated `database.ts`, `authSchemas.ts`, `organizationSchemas.ts`, `AuthContext.tsx`, `ProtectedRoute.tsx`, `RegisterPage.tsx`, `DashboardPage.tsx`, `DonorDashboard.tsx`, `ReceiverDashboard.tsx`, `AppLayout.tsx`, `AppNavbar.tsx`, `NearbyDonationsPage.tsx`, `DonationDetailPage.tsx`, `QrScannerPage.tsx`, `CollectionHistoryPage.tsx`, redesigned `SurpluslyLogo.tsx`/`favicon.svg`/`HeroIllustration.tsx`, updated `README.md`, and added `src/test/dualRoleOrg.test.tsx`. | `npm.cmd run typecheck`, `npm.cmd test` (78/78 passed across 10 files), `npm.cmd run build` (`tsc -b && vite build`) | Pass (0 errors; apply `010_dual_roles_and_org_receiver.sql` in Supabase SQL Editor for live DB) |
| 2026-12-13 | Original Logo Integration & QA Audit | Copied uploaded original logo (`media_1797145481378_590d7e85.jpg` → `public/surplusly-logo.jpg`), removed placeholder `public/favicon.svg`, updated `index.html` favicon, updated `SurpluslyLogo.tsx`, `AuthSplitLayout.tsx`, `HeroIllustration.tsx`, `DashboardShared.tsx`, `OrganizationVerificationPage.tsx`, `OrganizationStatusPage.tsx`, `AdminPage.tsx`, and `dualRoleOrg.test.tsx`. Ran live browser QA at `http://localhost:5175/` (`1280×800`, `768×1024`, `375×812`) plus full TypeScript/Vitest/Vite verification. | `npm.cmd run typecheck`, `npm.cmd test` (78/78 passed across 10 files), `npm.cmd run build`, browser QA on `http://localhost:5175/` | Pass (0 console/network errors, 0 horizontal overflow; live authenticated DB tests pending execution of `010_dual_roles_and_org_receiver.sql` in Supabase) |
| 2026-12-13 | Hotfix `011` (`get_available_donations_nearby` & `get_donation_detail_safe`) | Added standalone hotfix [011_fix_discovery_ambiguous_id.sql](file:///c:/Users/notno/OneDrive/Desktop/surplusly/supabase/migrations/011_fix_discovery_ambiguous_id.sql) and aliased `public.profiles p` (`p.id = auth.uid()`) to resolve PostgreSQL `42702` `"column reference 'id' is ambiguous"` caused by `RETURNS TABLE(id UUID, ...)`; updated `README.md`. | SQL RPC signature & alias inspection (zero SQL executed) | Complete — ready to apply `011_fix_discovery_ambiguous_id.sql` directly in Supabase SQL Editor |
