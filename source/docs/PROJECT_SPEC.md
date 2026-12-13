# SURPLUSLY — Master Project Specification

> **Tagline:** *Extra for You, Essential for Someone* · **Subtitle:** *Peer-to-Peer Exchange*  
> **Stack:** React 18+, TypeScript (strict), Vite, Tailwind CSS, Supabase (Auth, PostgreSQL + PostGIS, Storage, Realtime, Edge Functions)

---

## 1. Product Overview & Core Principles

**Surplusly** is a production-ready surplus food and useful-item donation and low-cost redistribution platform connecting verified individual/business **Donors**, verified **Receiver Organizations** (NGOs, Shelter Homes, Orphanages, Community Kitchens, Educational Charities), and platform **Admins**.

### Core Invariants
1. **Food Safety & Zero-Profit Food Rule:** Items in **Food**, **Bakery**, and **Packaged Food** are **always FREE** (`pricing_type = 'free'`, `price = 0`). The UI and backend database constraints strictly forbid pricing food items.
2. **Low-Price Non-Food Option:** Eligible non-food categories (**Electronics**, **Clothes**, **Books**, **Stationery**, **Household**, **Other**) may be listed as **Donate Free** or **Sell at Low Price**.
3. **15 KM Radius Matching:** Published listings automatically match and notify all **verified** organizations within a **15 km** radius using geospatial distance calculations.
4. **Trust & Verification First:** Organization receivers must submit official registration documents and pass manual Admin verification before claiming restricted/organization-only donations or receiving charitable money donations.
5. **Privacy Until Acceptance:** Exact pickup street addresses and donor contact phone numbers are masked from public discovery feeds and revealed only after a request is accepted (or to Admins).
6. **One-Time QR Handover:** Physical collection is verified through a single-use, time-bound QR code / 6-digit backup token that atomically finalizes the donation, releases pending non-food sale escrow into the Donor's Sales Wallet, and records verified impact metrics.
7. **Financial Ledger Separation:** **Non-Food Sales Wallet** funds and **Charitable Money Donations** are stored in completely separate tables, flows, and accounting ledgers.
8. **No Fake Functionality:** All actions, statuses, counts, wallet balances, notifications, and exports must reflect persisted Supabase database state—never mocked success responses.

---

## 2. Brand Identity & Visual Design System

Derived directly from the Surplusly logo and UI reference designs:

### 2.1 Logo & Brand Assets
- **Icon Mark:** Interlocking circular dual-arrow `"S"` loop representing circular exchange (left arrow in Ocean Blue, right arrow in Emerald Teal).
- **Wordmark:** `SURPLUSLY` in bold geometric sans-serif (`#0F2942`), accompanied by uppercase subtitle `PEER-TO-PEER EXCHANGE` in muted slate.
- **Hero Messaging:** `"Give More. Waste Less."` (`Give More.` in deep navy, `Waste Less.` in vibrant emerald teal) + `"Together for a Better Tomorrow"`.

### 2.2 Color Palette
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `brand-navy` | `#0F2942` | Primary headings, wordmark, high-contrast body text |
| `brand-blue` | `#0277BD` / `#0070C9` | Primary CTA buttons, active states, links, left logo arrow |
| `brand-blue-soft` | `#EBF5FF` | Active navigation pills, info highlights, step badges |
| `brand-teal` | `#00A88F` | Secondary brand accent, "Waste Less." highlight, right logo arrow |
| `brand-mint-soft` | `#E6F7F4` | Verified badges, trust checklist cards, countdown pills |
| `bg-canvas` | `#F4F8FB` | Application page background |
| `bg-surface` | `#FFFFFF` | Cards, navigation bars, modals, form containers |
| `border-subtle` | `#E2ECF5` | Card borders, dividers, input borders |
| `text-muted` | `#5E738A` | Subtitles, metadata, placeholders |
| `status-warning` | `#D97706` / `#FEF3C7` | Pending verification, expiring soon |
| `status-danger` | `#DC2626` / `#FEE2E2` | Notification badges, rejected, expired, reports |
| `status-success` | `#059669` / `#D1FAE5` | Verified, collected, credited |

### 2.3 Typography & Surface Styling
- **Font Family:** `Plus Jakarta Sans` or `Inter` (headings & UI), `Caveat` / handwritten accent optional for hero script (`"Together for a Better Tomorrow"`), `JetBrains Mono` for QR codes, transaction IDs, and registration numbers.
- **Radii & Elevation:** Generous rounded corners (`12px` inputs, `16px–20px` cards, `9999px` pill buttons/nav tabs/status badges), soft diffuse shadows (`0 4px 20px rgba(15, 41, 66, 0.05)`), subtle `1px solid #E2ECF5` borders, soft icy-blue to mint-green hero/sidebar promo gradients.

### 2.4 Core Screen Layouts (Matching Reference Designs)
1. **Auth / Split Sign-In & Sign-Up (`/` auth modal or `/login`, `/register`):**
   - Left panel: Icy sky-tinted brand showcase with Surplusly loop mark, wordmark, `"EXTRA FOR YOU, ESSENTIAL FOR SOMEONE"`, and value proposition.
   - Right panel: Clean white form card (`WELCOME TO SURPLUSLY`, `Sign in to continue`, Google OAuth button, divider `or continue with email`, email/password with `Show` toggle, `Forgot password?`, primary blue `Sign in with email` button, `Create an account` with role selection: Donor vs. Organization/Receiver).
2. **Home & Discovery Dashboard (`/`, `/explore`):**
   - Sticky top navbar: Brand logo, pill nav (`Home`, `Donate`, `Request`, `Wallet`, `My Activity`, `Reports`), right-side location selector (`City v`), notification bell with unread counter, user avatar dropdown (`My Profile`, `Organization Verification [Status]`, `My Donations`, `My Requests`, `Wallet & Transactions`, `Notifications`, `Settings`, `Help & Support`, `Logout`).
   - Hero Carousel Banner with CTAs (`Start Donating ->`, `Request Items`).
   - Elevated Search & Location Bar (`Your Location` dropdown + keyword search for food, items, or organizations).
   - Horizontal Category Icon Strip (`Food`, `Bakery Items`, `Packaged Food`, `Electronics`, `Clothes`, `Books`, `Stationery`, `Household`, `Others`, `View All ->`).
   - Quick Action Strip (`Donate Something Useful`, `Request Items Near You`, `Donate Money (Help Instantly)`, `Scan QR for Collection`, `Report an Issue`).
   - `Nearby Donations` 4-column card grid (photo, top-left expiry countdown pill `2h Left`, top-right bookmark heart, title, donor/org name, distance `Coimbatore • 1.2 km`, category pill, Free or Low Price badge) + right-hand `A Trusted & Secure Platform` summary card.
3. **Organization Verification Page (`/organization/verification`):**
   - Persistent Left Sidebar (`My Profile`, `Organization Verification [Badge]`, `My Donations`, `My Requests`, `Wallet & Transactions`, `Notifications`, `Settings`, `Help & Support`, `Logout`) + `"Your Trust Our Priority"` card.
   - Header banner with NGO building illustration, live `Verification Status` card (`Not Submitted` / `Pending` / `Approved` / `Rejected` + `Track Status ->`), 2-column form (`Basic Information` + `Document Verification` 2x2 upload grid + `Contact Information` + `Why Verification?` card), bottom `Save as Draft` and `Submit for Verification ->` bar.
4. **Create a Donation Page (`/donate/new`, `/donate/:id/edit`):**
   - Left Donor Sidebar + `"Small acts create a big impact"` card.
   - Center 4-step guided form (`1 Basic Details`, `2 Category Specific`, `3 Collection Details`, `4 Preview & Submit`) with collapsible sections, photo (max 5, 5MB each) & optional video (max 1, 50MB) uploader, dynamic category fields, map pickup picker, `Save as Draft`, and `Next: Preview Donation ->`.
   - Right Sidebar: `Trust & Security` checklist (`Verified Donor`, `Photo & Document Validation`, `Duplicate Listing Detection`, `Report Suspicious Listing`, `Secure Contact Information`, `Admin Moderation`, `QR Collection Confirmation`), `Donation Type` selector (`Donate Free` vs `Sell at Low Price` with automatic lock on food categories), and impact graphic.

---

## 3. Roles & Role-Based Access Control (RBAC)

| Role | Capabilities | Restrictions |
| :--- | :--- | :--- |
| **Donor** (`donor`) | Create/draft/publish donations (free or low-price non-food), review/accept/reject receiver requests, generate/display or scan collection QR, manage Non-Food Sales Wallet & payout requests, make charitable money donations, save items, view impact certificates, review receivers, report issues, open support tickets. | Cannot claim organization-exclusive bulk/food donations unless also registered/approved; cannot access Admin routes; cannot price Food/Bakery/Packaged Food. |
| **Receiver / Organization** (`receiver`) | Register organization & upload verification docs, browse/search/filter nearby listings within 15 km, receive real-time 15 km match notifications, request full/partial quantities, scan/present one-time QR at pickup, receive charitable money donations (once verified), rate donors, download impact receipts, open support tickets. | **Unverified** receivers can browse public metadata and edit their verification application, but **cannot** submit donation claim requests or receive charitable funds until `verification_status = 'approved'`. |
| **Admin** (`admin`) | Full platform oversight: review & approve/reject organization verifications, moderate flagged/pending/duplicate donation listings, manage users (warn/suspend/verify), approve/reject non-food wallet payout requests, manage charitable funds/disbursements, resolve reports & support tickets, view analytics, export CSV/JSON, inspect immutable audit logs. | Admin role cannot be self-assigned during public signup; assigned only via database seed/privileged admin action. |

---

## 4. Detailed Feature Specifications

### 4.1 Authentication & Onboarding
- **Providers:** Email/Password signup & login + Google OAuth (via Supabase Auth).
- **Registration Flow:**
  - User chooses account intent: **Donor** or **Receiver (Organization)**.
  - Email verification required; mobile number OTP/verification indicator stored on profile (`phone_verified`).
  - Password reset (`Forgot password?`) and change password in Security Settings.
- **Session & Route Protection:**
  - Protected routes guard by auth state, role (`donor`, `receiver`, `admin`), and organization verification state where applicable.
  - Suspended/banned accounts are blocked from mutating data and shown an account status notice with support contact.

### 4.2 Organization Registration & Manual Document Verification
- **Basic Information:**
  - `organization_name` (required, string)
  - `organization_type` (required enum: `NGO`, `Shelter Home`, `Orphanage`, `Old Age Home`, `Community Kitchen`, `Educational Trust`, `Religious Charity`, `Other`)
  - `registration_number` (required, string, unique/indexed)
  - `year_of_establishment` (optional/integer, 1800–current year)
  - `about` (text, max 500 chars)
- **Contact Information:**
  - `authorized_person_name` (required)
  - `official_email` (required, valid email)
  - `mobile_number` (required, verified status badge)
  - `full_address` (required)
  - `pincode` (required)
  - `latitude` / `longitude` (geocoded or pinned on map — **required for 15 km matching**)
- **Document Verification Uploads (Private Supabase Storage Bucket `org-documents`):**
  1. **Government Registration Certificate** (Required — PDF, JPG, PNG; max 5 MB)
  2. **Organization ID / Authorization Proof** (Required — PDF, JPG, PNG; max 5 MB)
  3. **Organization Logo** (Optional — PNG, JPG; max 2 MB; stored in public/signed avatar bucket)
  4. **FSSAI Certificate** (Conditional/If handling food — PDF, JPG, PNG; max 5 MB)
- **Workflow States:**
  - `draft` -> `pending` -> `approved` | `rejected` (with mandatory `rejection_reason` from Admin; org can edit & resubmit).
  - `Track Status` modal/timeline shows submitted timestamp, review stage, reviewer notes, and verification history.
  - Admin views documents securely via short-lived signed URLs; every approval/rejection writes to `admin_audit_logs` and sends an in-app notification to the organization.

### 4.3 Categories & Dynamic Donation Forms
All **9 Categories** are supported:
1. `food` — **Food** (Always FREE)
2. `bakery` — **Bakery** / Bakery Items (Always FREE)
3. `packaged_food` — **Packaged Food** (Always FREE)
4. `electronics` — **Electronics** (Free or Low Price)
5. `clothes` — **Clothes** (Free or Low Price)
6. `books` — **Books** (Free or Low Price)
7. `stationery` — **Stationery** (Free or Low Price)
8. `household` — **Household** (Free or Low Price)
9. `other` — **Other** (Free or Low Price)

#### Step 1: Basic Donation Details (Common)
- `category` (required, 9-category enum)
- `title` / Item or Food Name (required, 3–120 chars)
- `quantity_total` (required, numeric > 0) & `quantity_unit` (required, category-appropriate units: `Packets`, `Meals`, `Kg`, `Grams`, `Liters`, `Loaves`, `Pieces`, `Boxes`, `Sets`, `Pairs`, `Bundles`)
- `description` (required, max 500 chars)
- `pricing_type`: `'free'` | `'low_price'` (automatically locked to `'free'` for `food`, `bakery`, `packaged_food`).
- `price_amount`: numeric >= 0 (required > 0 when `pricing_type = 'low_price'`; enforced <= configurable low-price cap or fair-price guideline; currency `INR` / configurable).
- **Media Uploads (`donation-media` bucket):**
  - Photos: 1 to 5 images (JPG, PNG, WEBP; max 5 MB each). First image is cover thumbnail.
  - Video: Optional 1 video (MP4, WEBM; max 50 MB).

#### Step 2: Category-Specific Fields (Stored in structured `category_details` JSONB + validated with Zod)
- **Food (`food`):**
  - `preparation_datetime` (required, ISO timestamp, cannot be future)
  - `collection_deadline` (required, ISO timestamp, must be > now and > preparation_datetime)
  - `packed_status` (required: `Packed` | `Unpacked`)
  - `storage_details` (required: `Room Temperature` | `Refrigerated` | `Hot / Insulated` | `Frozen`)
  - `food_type` (optional/recommended: `Vegetarian` | `Vegan` | `Non-Vegetarian` | `Mixed`)
  - `fssai_number` (optional, 14-digit format helper)
  - `allergens` (optional tags: Nuts, Dairy, Gluten, Soy, etc.)
- **Bakery (`bakery`):**
  - `baked_datetime` (required)
  - `best_before_datetime` / `collection_deadline` (required)
  - `packed_status` (required: `Packed` | `Unpacked`)
  - `storage_details` (required: `Room Temperature` | `Refrigerated` | `Airtight Container`)
  - `contains_egg` / `dietary_info` (`Veg / Eggless` | `Contains Egg`)
  - `fssai_number` (optional)
- **Packaged Food (`packaged_food`):**
  - `brand_name` (required)
  - `expiry_date` (required, must be future date)
  - `collection_deadline` (required, <= expiry_date)
  - `seal_status` (required: `Factory Sealed` — opened packages disallowed for safety)
  - `storage_details` (required: `Dry / Cool Place` | `Refrigerated` | `Frozen`)
  - `batch_or_fssai` (optional)
- **Electronics (`electronics`):**
  - `brand_model` (required)
  - `condition` (required: `Like New` | `Good` | `Fair / Working` | `Needs Minor Repair`)
  - `working_status` (required: `Fully Working` | `Partially Working`)
  - `age_years` (optional)
  - `accessories_included` (optional text, e.g., Charger, Cable, Bag)
  - `warranty_remaining` (boolean + details)
- **Clothes (`clothes`):**
  - `clothing_type` (required: `Tops/Shirts`, `Pants/Trousers`, `Winter Wear`, `Kids Wear`, `Ethnic`, `Footwear`, `Uniforms`, `Mixed`)
  - `size_range` (required: `XS`, `S`, `M`, `L`, `XL`, `XXL`, `Free Size`, `Kids (Age)`, `Assorted`)
  - `gender_target` (required: `Men`, `Women`, `Kids`, `Unisex`)
  - `condition` (required: `New with Tags` | `Gently Used` | `Clean & Wearable`)
  - `washed_sanitized` (required boolean confirmation)
- **Books (`books`):**
  - `book_genre_subject` (required: `Academic / Textbooks`, `Competitive Exams`, `Fiction`, `Non-Fiction`, `Children's Books`, `Reference`)
  - `education_level` (optional: `Primary`, `High School`, `College`, `General`)
  - `language` (required)
  - `condition` (required: `New` | `Good` | `Readable / Annotated`)
  - `author_or_publisher` (optional)
- **Stationery (`stationery`):**
  - `item_subtype` (required: `Notebooks`, `Pens/Pencils`, `Art Supplies`, `Geometry/Calculators`, `Backpacks`, `Mixed Kit`)
  - `condition` (required: `Brand New` | `Unused Surplus` | `Gently Used`)
  - `suitable_for` (optional: `School Students`, `College`, `Office`, `Art`)
- **Household (`household`):**
  - `item_type` (required: `Furniture`, `Kitchenware`, `Bedding/Linens`, `Appliances`, `Cleaning/Storage`, `Other`)
  - `condition` (required: `New` | `Good` | `Fair`)
  - `dimensions_or_weight` (optional)
  - `material` (optional)
- **Other (`other`):**
  - `item_type_label` (required)
  - `condition` (required: `New` | `Good` | `Fair`)
  - `usage_notes` (optional)

#### Step 3: Collection Details
- `pickup_lat`, `pickup_lng` (required via interactive map picker or address geocoding)
- `pickup_address` (required, max 200 chars — masked in public views!)
- `pickup_city`, `pickup_pincode` (required for coarse public location e.g. `Coimbatore • 1.2 km`)
- `contact_person_name` (required)
- `contact_number` (required — masked until request accepted)
- `available_pickup_timings` (required, e.g. time window / slots)
- `collection_instructions` (optional, max 200 chars)
- `listing_expiry` (derived from `collection_deadline` for perishables, or configurable up to 30 days for non-food items)

#### Step 4: Preview, Drafts, Duplicate Detection & Moderation
- **Save as Draft:** Persisted in `donations` with `status = 'draft'`; editable anytime before publishing.
- **Duplicate Listing Detection:** Before publishing, checks recent active listings by the same donor with matching category + high title similarity or identical image hash/filename and warns the donor / flags for Admin review.
- **Moderation Mode:** Configurable platform setting or risk-based moderation (`pending_review` vs instant `active` for trusted verified donors with Admin post-moderation and reporting).

### 4.4 15 KM Geolocation Matching & Notifications
- **Distance Calculation:** PostgreSQL PostGIS `ST_DWithin` / Haversine formula (`earth_radius = 6371 km`) computing exact distance between `donations.(pickup_lat, pickup_lng)` and `organizations.(latitude, longitude)` or user's selected location.
- **Automatic Broadcast on Publish:**
  - When a donation transitions to `active` (published & approved), a backend database trigger / Supabase Edge Function queries all **verified** organizations (`verification_status = 'approved'`) within **15.0 km** (`<= 15 km`).
  - Inserts a `notifications` row (`type = 'nearby_donation_match'`) for each matching organization's primary user/members, including distance in km and item summary.
  - Delivered in real time via **Supabase Realtime** (and optional email notification preference).
- **Discovery Filtering:**
  - Users can browse listings sorted by distance (`<= 15 km` default nearby filter, expandable or searchable by city/keyword/category/free-vs-low-price/expiry).

### 4.5 Donation Requests, Quantity Reservation, Acceptance & Tracking
- **Request Creation (Verified Receivers / Eligible Buyers for Low-Price Non-Food):**
  - Receiver specifies `requested_quantity` (`1 <= requested_quantity <= quantity_remaining`), preferred `pickup_slot`, and optional `note`.
  - **Atomic Quantity Reservation:** Database RPC (`create_donation_request`) uses row-level locking (`SELECT ... FOR UPDATE`) on the `donations` row to verify `quantity_remaining >= requested_quantity`.
  - **Reservation Policy:** Quantity is reserved immediately upon Donor acceptance (or soft-held during checkout for low-price purchases) so concurrent receivers cannot over-claim remaining stock:
    - `quantity_remaining = quantity_total - sum(accepted/reserved/collected quantities)`.
    - If `quantity_remaining == 0`, donation status transitions to `reserved` / `fully_allocated`.
- **Lifecycle States (`donation_requests.status`):**
  1. `pending` — Waiting for Donor response (or payment confirmation for low-price items).
  2. `accepted` — Donor approved; quantity deducted/reserved; pickup address & contact phone unlocked; **One-time QR Code generated**.
  3. `rejected` — Donor declined with optional reason.
  4. `cancelled` — Cancelled by Receiver before pickup (atomically releases reserved quantity back to `quantity_remaining`).
  5. `collected` — Completed via One-time QR scan verification.
  6. `expired` — Pickup window elapsed without collection (auto-releases or marks expired).

### 4.6 One-Time QR Collection Verification
- **Token Generation:** Upon request `accepted`, backend generates a cryptographically random 32-byte URL-safe `qr_token` (stored hashed or unique token string in `collection_qr_tokens`) and a human-readable 6-character backup verification code (`backup_code`), bound to `request_id`, `donation_id`, `donor_id`, and `receiver_id`, with `expires_at` matching pickup deadline.
- **Handover Flow:**
  - Receiver displays the QR code (or backup code) at pickup (`Scan QR for Collection` / My Requests), OR Donor scans Receiver's QR using camera (`html5-qrcode` / `qr-scanner`) or enters the 6-character code.
  - Backend RPC `verify_collection_qr(token_or_code)` verifies:
    - Caller is the authorized Donor (or authorized Receiver depending on handover direction—specifically Donor scans Receiver's pickup pass OR enters Receiver's pickup code to confirm physical handover, preventing unilateral self-completion).
    - Token `used_at IS NULL` and `expires_at > now()`.
    - Request status is `accepted`.
  - **Atomic Effects on Success:**
    - Marks `collection_qr_tokens.used_at = now()`, `used_by = auth.uid()`.
    - Marks `donation_requests.status = 'collected'`, `collected_at = now()`.
    - If all quantities of `donations` are collected (`quantity_remaining = 0` and no remaining open accepted requests), marks `donations.status = 'completed'`.
    - If low-price non-food sale: moves funds from `pending_escrow` to `available_balance` in Donor's `sales_wallets` ledger.
    - Records impact metrics (`meals_equivalent`, `weight_kg`, `items_count`) and writes to `activity_logs`.
    - Triggers mutual review prompt notification for both Donor and Receiver.

### 4.7 Separate Non-Food Sales Wallet & Charitable Money Donations
Two strictly separated financial domains:

#### A. Non-Food Sales Wallet (Donors selling eligible non-food items at low prices)
- **Purchase Flow:**
  - Buyer/Receiver selects `Sell at Low Price` item -> initiates payment checkout (payment intent via Edge Function with test/live gateway webhook support; zero fake client-side completion).
  - On verified payment confirmation webhook, transaction is recorded as `escrow_held` in `wallet_transactions` and request enters `accepted` / QR issued.
  - Upon **QR Collection Verification**, escrow is released into Donor's `sales_wallets.available_balance`.
- **Wallet Dashboard:**
  - Shows `Available Balance`, `Pending Escrow` (awaiting QR pickup), `Total Earned`, and `Total Withdrawn`.
  - **Payout / Withdrawal Requests:** Donor links bank/UPI details and requests withdrawal (`min_withdrawal` validation) -> status `pending` -> Admin reviews & marks `paid` / `rejected` with reference ID.
  - Full immutable transaction ledger (`sale_escrow`, `sale_released`, `withdrawal_requested`, `withdrawal_paid`, `refund`).

#### B. Charitable Money Donations ("Donate Money — Help Instantly")
- **Purpose:** Direct financial donations to **verified organizations** (or platform-verified relief campaigns).
- **Strict Separation:** Stored in `charity_donations` table—never mixed with `sales_wallets`.
- **Flow:**
  - User selects a verified organization (or campaign), amount, optional message, and completes verified payment checkout.
  - Platform records transaction ID, payment status (`pending`, `succeeded`, `failed`, `refunded`), and generates a downloadable **Charitable Donation Receipt** with organization details and timestamp.

### 4.8 Notifications & Automatic Expiry
- **Notification Center:**
  - In-app bell popover + dedicated `/notifications` page with filters (`All`, `Unread`, `Nearby Matches`, `Requests`, `Verification`, `Wallet`).
  - Real-time updates via Supabase Realtime `postgres_changes` on `notifications`.
  - Types: `nearby_donation_match`, `request_received`, `request_accepted`, `request_rejected`, `qr_collected`, `donation_expiring_soon`, `donation_expired`, `verification_approved`, `verification_rejected`, `wallet_credited`, `payout_updated`, `new_review`, `ticket_updated`.
- **Automatic Expiry:**
  - Scheduled Supabase Edge Function / `pg_cron` job runs every 5–15 minutes:
    - Finds `active` donations where `expires_at <= now()` -> sets `status = 'expired'`, cancels open `pending` requests, notifies Donor.
    - Finds `active` donations expiring within 2 hours (`donation_expiring_soon`) -> notifies Donor once (`expiring_notified = true`).
    - Marks overdue `accepted` pickup requests past `collection_deadline` as `expired` and logs event.
  - UI displays live countdown pills (`2h Left`, `4h Left`, `Expired`) computed from `expires_at`.

### 4.9 Profile & Account Settings (All Roles)
- **My Profile:** Avatar upload, full name, role badge, verification badges (Email Verified, Mobile Verified, Organization Verified), bio, default city & saved pickup/delivery addresses with map coordinates.
- **Account & Notification Settings:**
  - Toggle in-app & email notifications per category (15 km match alerts, request updates, expiry alerts, wallet updates).
  - Discovery radius preference (default `15 km`, configurable up to e.g. `50 km` for browsing while matching broadcasts remain `15 km`).
  - Security: Change password, active session info, logout all devices, account deactivation request.

### 4.10 Saved Items, Impact Certificates & Activity Timeline
- **Saved Items (`/saved`):** Bookmark/unbookmark any donation via heart toggle (`saved_items` table); quick filter and availability status.
- **Impact Certificates (`/impact` or `/reports`):**
  - Aggregated verified statistics derived strictly from `collected` donations and `succeeded` charity donations: Total Donations Completed, Estimated Meals Shared, Kg Diverted from Waste, Non-Food Items Reused, Verified Charitable Contribution.
  - Generate & download/print a branded **Surplusly Impact Certificate** (PDF/print-ready view with unique certificate verification code and date range).
- **Account Activity Timeline (`/activity`):**
  - Chronological audit-backed feed of user actions: listing created/published, verification submitted/approved, request sent/accepted, QR verified, wallet payout, review submitted, certificate generated.

### 4.11 Reviews, Ratings, Trust Score & Reports
- **Reviews & Ratings:**
  - Unlocked **only** after `donation_requests.status = 'collected'` (prevents fake reviews).
  - Mutual 1–5 star rating + written comment between Donor and Receiver.
  - Displays average rating and review count on Donor and Organization profiles.
- **Trust Score (0–100, transparent deterministic calculation):**
  - Weighted score calculated server-side from: Email/Phone verification (+15), Organization verification (+20 for orgs) / Profile completeness (+10), Completed QR-verified transactions (up to +35), Average star rating (up to +20), minus validated reports/no-shows penalty.
- **Reports & Moderation (`/reports/new` or item `Report an Issue`):**
  - Report reasons: `Expired/Spoiled Food`, `Misleading Info`, `Duplicate Listing`, `Suspected Fraud/Scam`, `Price Gouging on Low-Price Item`, `No-Show at Pickup`, `Inappropriate Content`.
  - Captures reporter, target type (`donation`, `user`, `organization`), target ID, reason, description, optional screenshot evidence.
  - Routes directly to Admin Moderation Queue.

### 4.12 Help Centre & Support Tickets
- **Help Centre (`/help`):** Searchable FAQ categorized by Donors, Receivers/NGOs, Food Safety & FSSAI, QR Collection, Payments & Wallet, Account & Privacy.
- **Support Tickets:**
  - Create ticket (`subject`, `category`, `priority`, `description`, optional attachment, optional linked donation/request ID).
  - Statuses: `open`, `in_progress`, `waiting_on_user`, `resolved`, `closed`.
  - Threaded replies between User and Admin.

### 4.13 Admin Dashboard, Analytics & Exports (`/admin`)
- **Overview Analytics:**
  - Total users (Donors vs Receivers), pending org verifications, active donations by category, completed collections, total food weight/meals saved, low-price sales volume vs charitable donations volume, open reports & tickets.
  - Time-series charts (donations over time, category breakdown, city breakdown).
- **Operational Queues:**
  1. **Organization Verification Queue:** Inspect form fields & signed document previews, Approve or Reject with mandatory reason.
  2. **Donation & Duplicate Moderation Queue:** Review flagged, suspicious, or pending listings; approve, hide/remove, or warn donor.
  3. **Reports & Disputes Queue:** Investigate user/listing reports, resolve with action notes, suspend users if needed.
  4. **Wallet Payouts & Financial Ledger:** Review Donor payout requests, enter payout reference & mark `paid` or `rejected`; view charitable donation logs.
  5. **Support Tickets Console:** Filter, assign, reply, and resolve user tickets.
  6. **User Directory:** Search users, view trust scores, manage roles/suspension status.
- **Exports:** One-click CSV / JSON exports for Donations, Organizations, Wallet Payouts, Charitable Donations, Impact Summary, and Audit Logs.

---

## 5. Architecture, Database Schema & Security

### 5.1 Supabase Database Schema (Core Tables)
- `profiles` (`id` PK FK `auth.users`, `full_name`, `email`, `phone`, `phone_verified`, `role`, `avatar_url`, `default_city`, `default_lat`, `default_lng`, `trust_score`, `is_suspended`, `created_at`, `updated_at`)
- `organizations` (`id` PK, `owner_id` FK `profiles`, `name`, `org_type`, `registration_number`, `year_established`, `about`, `authorized_person`, `official_email`, `phone`, `address`, `pincode`, `latitude`, `longitude`, `location` geography(Point,4326), `logo_url`, `verification_status`, `rejection_reason`, `verified_by`, `verified_at`, `created_at`, `updated_at`)
- `organization_documents` (`id` PK, `organization_id` FK, `doc_type`, `storage_path`, `file_name`, `mime_type`, `size_bytes`, `uploaded_at`)
- `donations` (`id` PK, `donor_id` FK `profiles`, `category`, `title`, `description`, `quantity_total`, `quantity_remaining`, `quantity_unit`, `pricing_type`, `price_amount`, `currency`, `category_details` jsonb, `pickup_address`, `pickup_city`, `pickup_pincode`, `pickup_lat`, `pickup_lng`, `location` geography(Point,4326), `contact_name`, `contact_phone`, `pickup_timings`, `collection_instructions`, `status`, `is_duplicate_flagged`, `expires_at`, `expiring_notified`, `published_at`, `created_at`, `updated_at`)
  - **DB Check Constraints:**
    - `CHECK (category NOT IN ('food', 'bakery', 'packaged_food') OR (pricing_type = 'free' AND price_amount = 0))`
    - `CHECK (quantity_remaining >= 0 AND quantity_remaining <= quantity_total)`
- `donation_media` (`id` PK, `donation_id` FK, `media_type` (`image`|`video`), `storage_path`, `sort_order`, `size_bytes`, `created_at`)
- `donation_requests` (`id` PK, `donation_id` FK, `requester_id` FK `profiles`, `organization_id` FK `organizations` nullable, `requested_quantity`, `preferred_pickup_time`, `note`, `status`, `rejection_reason`, `payment_status`, `amount_paid`, `accepted_at`, `collected_at`, `created_at`, `updated_at`)
- `collection_qr_tokens` (`id` PK, `request_id` FK unique, `token_hash` unique, `backup_code`, `expires_at`, `used_at`, `used_by`, `created_at`)
- `sales_wallets` (`user_id` PK FK `profiles`, `available_balance`, `pending_escrow`, `total_earned`, `total_withdrawn`, `payout_details` jsonb, `updated_at`)
- `wallet_transactions` (`id` PK, `wallet_user_id` FK, `request_id` FK nullable, `type`, `amount`, `status`, `reference_code`, `notes`, `created_at`)
- `payout_requests` (`id` PK, `user_id` FK, `amount`, `payout_method` jsonb, `status`, `admin_notes`, `processed_by`, `processed_at`, `created_at`)
- `charity_donations` (`id` PK, `donor_id` FK `profiles`, `organization_id` FK `organizations`, `amount`, `currency`, `payment_provider_ref`, `status`, `message`, `receipt_number`, `created_at`)
- `notifications` (`id` PK, `user_id` FK, `type`, `title`, `body`, `data` jsonb, `is_read`, `created_at`)
- `saved_items` (`user_id` FK, `donation_id` FK, `created_at`, PK `(user_id, donation_id)`)
- `reviews` (`id` PK, `request_id` FK, `reviewer_id` FK, `reviewee_id` FK, `rating` 1..5, `comment`, `created_at`, unique `(request_id, reviewer_id)`)
- `reports` (`id` PK, `reporter_id` FK, `target_type`, `target_id`, `reason`, `description`, `evidence_path`, `status`, `admin_resolution`, `resolved_by`, `resolved_at`, `created_at`)
- `support_tickets` (`id` PK, `user_id` FK, `subject`, `category`, `priority`, `status`, `created_at`, `updated_at`)
- `support_ticket_messages` (`id` PK, `ticket_id` FK, `sender_id` FK, `message`, `attachment_path`, `created_at`)
- `activity_logs` (`id` PK, `user_id` FK, `action_type`, `entity_type`, `entity_id`, `metadata` jsonb, `created_at`)
- `admin_audit_logs` (`id` PK, `admin_id` FK, `action`, `target_type`, `target_id`, `details` jsonb, `created_at`)

### 5.2 Security, Privacy & RLS Rules
1. **Row Level Security (RLS) Enabled on All Tables:** Default deny; explicit policies per role and ownership.
2. **PII Masking:** Public discovery queries use a Postgres view or RPC (`get_nearby_donations`) that computes `distance_km` and returns `pickup_city`, `pickup_pincode`, and approximate/jittered map pin—**omitting** `pickup_address` and `contact_phone` unless `auth.uid() = donor_id`, caller is `admin`, or caller has an `accepted`/`collected` request for that donation.
3. **Private Storage Buckets:**
   - `org-documents` & `ticket-attachments` & `report-evidence`: **Private**; uploaded by owner, accessed only by owner and Admin via short-lived signed URLs.
   - `donation-media` & `avatars`: Public read (or signed URLs), write restricted to authenticated owner with MIME & size checks.
4. **Atomic RPC Functions (`SECURITY DEFINER` with strict `auth.uid()` checks):**
   - `publish_donation(donation_id)` -> validates fields, checks duplicates, sets `active`, triggers 15 km org match notifications.
   - `create_donation_request(donation_id, qty, ...)` -> checks org verification (for free/org-only), locks donation row, creates request.
   - `respond_donation_request(request_id, decision)` -> donor-only, atomically reserves quantity and generates one-time QR token.
   - `verify_collection_qr(token_or_code)` -> validates single-use QR, marks collected, releases escrow to `sales_wallets`, updates trust/impact logs.
   - `request_wallet_payout(amount, details)` -> locks wallet row, checks `available_balance >= amount`, creates pending payout.
5. **Payment Security:** Webhook signature verification in Supabase Edge Functions; idempotency keys on all payment & wallet ledger inserts.

---

## 6. Testing & Verification Strategy
- **Unit Tests (Vitest + React Testing Library):**
  - Category validation schemas (ensuring food/bakery/packaged food reject `low_price` and require food safety fields).
  - Distance formatting, countdown expiry helpers, Trust Score display helpers, CSV export escaping.
- **Database & RLS Verification:**
  - Verify unverified organizations cannot claim restricted donations.
  - Verify PII fields are hidden on public queries and visible only upon acceptance.
  - Verify concurrent request race conditions cannot make `quantity_remaining < 0`.
  - Verify QR token cannot be reused twice.
- **Build & E2E Smoke Checks:**
  - `tsc --noEmit` (zero TypeScript errors), `vite build` clean bundle, interactive browser verification of all core flows (Auth, Org Verification, Create Donation, 15 km Discovery, Request + QR Collection, Wallet/Charity, Admin Queue).

---

## 7. Implemented Migrations & Edge Functions Reference

- `001_initial_schema.sql` — Core tables, PostGIS extensions, Food Always Free constraint, signup trigger, storage buckets & RLS.
- `002_dashboard_read_policies.sql` — Donor and Receiver scoped read policies.
- `003_organization_verification.sql` — Manual Admin document verification & anti-self-approval triggers.
- `004_donations_and_discovery.sql` — Media policies, duplicate detection flag, 15 km PostGIS discovery RPC.
- `005_requests_and_acceptance.sql` — Atomic request submission, duplicate active request prevention, PII masking.
- `006_pickup_and_qr_collection.sql` — `ready_for_pickup` state, SHA-256 hashed single-use QR tokens, immutable `collections` table.
- `007_wallet_and_payments.sql` — Non-food escrow payments (`non_food_payments`), immutable `financial_audit_logs`, separate charity contributions, withdrawal reservations, webhook idempotency, and Food Always Free triggers.
- `008_notifications_and_communication.sql` — Notification categories, `notification_preferences` (Security Alerts locked ON), `dedup_key` idempotency, event triggers, and Realtime sync.
- `009_admin_analytics_trust_audit.sql` — Profile privilege-escalation lock (`guard_profile_privileged_columns`), append-only `admin_audit_logs`, safety `reports` RLS & masked queue, moderation & user restriction RPCs, and privacy-safe `get_admin_dashboard_overview`.
- **Edge Functions (`supabase/functions/`):** `create-payment-intent/index.ts` and `payment-webhook/index.ts`.
