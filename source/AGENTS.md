# AGENTS.md — Surplusly Engineering & AI Agent Guidelines

This repository hosts **SURPLUSLY** (*Extra for You, Essential for Someone* — Peer-to-Peer Exchange), a production-ready surplus donation and low-cost redistribution platform built with **React, TypeScript, Vite, Tailwind CSS, and Supabase**.

---

## 1. Mandatory Pre-Task Protocol
1. **Always read** `docs/PROJECT_SPEC.md` and `docs/BUILD_PROGRESS.md` before starting any task.
2. **Work strictly on the stage requested by the user.** Do not jump ahead or implement unrequested stages.
3. **Stop and confirm** when a stage is complete unless instructed otherwise.

---

## 2. Tech Stack & Code Quality Rules
- **Frontend:** React 18+, TypeScript (`strict: true`, zero `any` escapes where avoidable), Vite, Tailwind CSS, Zod for schema validation.
- **Backend:** Supabase (Auth, PostgreSQL + PostGIS, RLS, Storage, Realtime, Edge Functions).
- **Reuse existing code:** Check existing components, hooks, utils, and Supabase helpers before creating new ones. Never rewrite working files unnecessarily.
- **Minimal dependencies:** Avoid unnecessary npm packages, duplicated logic, or bloated abstractions.
- **Honesty & Real Behavior:**
  - Never ship fake/hardcoded mock data or fake success toasts presented as real functionality.
  - Every mutation must persist to Supabase (or fail cleanly with an accurate error state).
  - Never claim a feature or stage is complete until it has been tested and observed passing.
- **Progress Tracking:** After completing and verifying work, update `docs/BUILD_PROGRESS.md` with exact checks run and changed files.
- **Concise Reporting:** Keep replies short, structured, and list modified/created files clearly.

---

## 3. Brand Identity & UI Fidelity
Preserve the uploaded Surplusly logo and UI reference design language across all screens:
- **Brand Mark:** Interlocking circular dual-arrow `"S"` loop (Ocean Blue `#0277BD` + Emerald Teal `#00A88F`) with `SURPLUSLY` / `PEER-TO-PEER EXCHANGE`.
- **Palette:** Deep Navy `#0F2942` headings, Cerulean/Ocean Blue `#0070C9` / `#0277BD` primary CTAs, Emerald Teal `#00A88F` accents, Soft Sky `#F4F8FB` canvas, Crisp White `#FFFFFF` cards with `#E2ECF5` borders, Soft Mint `#E6F7F4` trust/countdown pills.
- **Layout Continuity:**
  - Split-screen Auth (`Sign in to continue` / `Create an account`).
  - Sticky top pill navbar (`Home`, `Donate`, `Request`, `Wallet`, `My Activity`, `Reports`) + city selector + bell badge + avatar dropdown.
  - Left-sidebar + main-workspace + right-trust/summary layout on Organization Verification and Create Donation workflows.
- **Do not** replace the Surplusly identity with generic templates or mismatched dark/neon themes.

---

## 4. Non-Negotiable Domain & Security Rules
1. **Food Always Free:** `food`, `bakery`, and `packaged_food` MUST always have `pricing_type = 'free'` and `price_amount = 0`—enforced in UI, Zod validation, and PostgreSQL `CHECK` constraints.
2. **All 9 Categories Supported:** `food`, `bakery`, `packaged_food`, `electronics`, `clothes`, `books`, `stationery`, `household`, `other`, each with its full category-specific fields in `docs/PROJECT_SPEC.md`.
3. **15 KM Geolocation Matching:** Published listings notify all verified organizations within 15 km (`ST_DWithin` / Haversine `<= 15 km`).
4. **Verification Gate:** Unverified receiver organizations cannot claim restricted donations or receive charitable funds until `verification_status = 'approved'`.
5. **PII Privacy:** Exact `pickup_address` and `contact_phone` MUST remain hidden on public/nearby feeds and reveal only after request acceptance (`accepted` / `collected`) or to Admins.
6. **Private KYC Storage:** `org-documents`, `report-evidence`, and `ticket-attachments` buckets must remain private; serve only via short-lived signed URLs to the owner and Admins.
7. **Atomic Transactions:** Quantity reservation, one-time QR collection verification, and wallet escrow/payout balances must run inside atomic PostgreSQL `SECURITY DEFINER` RPCs with row-level locks (`FOR UPDATE`) and strict `auth.uid()` authorization checks.
8. **Separate Financial Ledgers:** Never mix Non-Food Sales Wallet funds (`sales_wallets` / `wallet_transactions`) with Charitable Money Donations (`charity_donations`).
9. **Reviews & Trust Score:** Reviews are permitted only after `donation_requests.status = 'collected'`.

---

## 5. Verification Checklist Before Reporting Done
- Run `npx tsc --noEmit` (zero errors).
- Run `npm run build` (clean production build).
- Run relevant Vitest unit/integration tests (`npm test`).
- Manually or E2E verify UI workflows and Supabase RLS/state transitions for the active stage.
- Update `docs/BUILD_PROGRESS.md`.
