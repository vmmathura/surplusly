-- ============================================================================
-- SURPLUSLY — Initial PostgreSQL + PostGIS Schema, Constraints, Triggers & RLS
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Shared Utility Triggers & Security Helpers
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 3. Core Tables

-- 3.1 Profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  phone TEXT,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  role TEXT NOT NULL DEFAULT 'donor' CHECK (role IN ('donor', 'receiver', 'admin')),
  avatar_url TEXT,
  bio TEXT DEFAULT '',
  default_city TEXT DEFAULT '',
  default_lat DOUBLE PRECISION,
  default_lng DOUBLE PRECISION,
  discovery_radius_km INTEGER NOT NULL DEFAULT 15 CHECK (discovery_radius_km BETWEEN 1 AND 100),
  notification_preferences JSONB NOT NULL DEFAULT '{
    "nearby_matches": true,
    "request_updates": true,
    "expiry_alerts": true,
    "wallet_updates": true,
    "email_digest": false
  }'::jsonb,
  trust_score INTEGER NOT NULL DEFAULT 25 CHECK (trust_score BETWEEN 0 AND 100),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper function (must be created after public.profiles exists)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_suspended = FALSE
  );
$$;

-- Prevent self-escalation of role / trust_score / suspension via client updates
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    NEW.role := OLD.role;
    NEW.trust_score := OLD.trust_score;
    NEW.phone_verified := OLD.phone_verified;
    NEW.is_suspended := OLD.is_suspended;
    NEW.email := OLD.email;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profile_privileged_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- 3.2 Organizations
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  org_type TEXT NOT NULL CHECK (
    org_type IN (
      'NGO',
      'Shelter Home',
      'Orphanage',
      'Old Age Home',
      'Community Kitchen',
      'Educational Trust',
      'Religious Charity',
      'Other'
    )
  ),
  registration_number TEXT NOT NULL UNIQUE,
  year_established INTEGER CHECK (year_established IS NULL OR (year_established BETWEEN 1800 AND 2100)),
  about TEXT DEFAULT '',
  authorized_person TEXT NOT NULL,
  official_email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  pincode TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  location GEOGRAPHY(Point, 4326),
  logo_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    verification_status IN ('draft', 'pending', 'approved', 'rejected')
  ),
  rejection_reason TEXT,
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_organizations_owner ON public.organizations(owner_id);
CREATE INDEX IF NOT EXISTS idx_organizations_status ON public.organizations(verification_status);
CREATE INDEX IF NOT EXISTS idx_organizations_location ON public.organizations USING GIST(location);

CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.3 Organization Documents (Private KYC)
CREATE TABLE IF NOT EXISTS public.organization_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL CHECK (
    doc_type IN ('gov_registration', 'authorization_proof', 'fssai_certificate', 'other')
  ),
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.4 Donations (All 9 Categories + Food Always Free Invariant)
CREATE TABLE IF NOT EXISTS public.donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (
    category IN (
      'food',
      'bakery',
      'packaged_food',
      'electronics',
      'clothes',
      'books',
      'stationery',
      'household',
      'other'
    )
  ),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  quantity_total NUMERIC(10, 2) NOT NULL CHECK (quantity_total > 0),
  quantity_remaining NUMERIC(10, 2) NOT NULL,
  quantity_unit TEXT NOT NULL,
  pricing_type TEXT NOT NULL DEFAULT 'free' CHECK (pricing_type IN ('free', 'low_price')),
  price_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  category_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  pickup_address TEXT NOT NULL,
  pickup_city TEXT NOT NULL,
  pickup_pincode TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(Point, 4326),
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  pickup_timings TEXT NOT NULL,
  collection_instructions TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'pending_review', 'active', 'reserved', 'completed', 'expired', 'cancelled', 'removed')
  ),
  is_duplicate_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  expiring_notified BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_food_always_free CHECK (
    category NOT IN ('food', 'bakery', 'packaged_food')
    OR (pricing_type = 'free' AND price_amount = 0)
  ),
  CONSTRAINT chk_quantity_bounds CHECK (
    quantity_remaining >= 0 AND quantity_remaining <= quantity_total
  )
);

CREATE INDEX IF NOT EXISTS idx_donations_donor ON public.donations(donor_id);
CREATE INDEX IF NOT EXISTS idx_donations_status_cat ON public.donations(status, category);
CREATE INDEX IF NOT EXISTS idx_donations_location ON public.donations USING GIST(location);

CREATE TRIGGER trg_donations_updated_at
  BEFORE UPDATE ON public.donations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.5 Donation Media
CREATE TABLE IF NOT EXISTS public.donation_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  storage_path TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.6 Donation Requests
CREATE TABLE IF NOT EXISTS public.donation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  requested_quantity NUMERIC(10, 2) NOT NULL CHECK (requested_quantity > 0),
  preferred_pickup_time TEXT NOT NULL,
  note TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'rejected', 'cancelled', 'collected', 'expired')
  ),
  rejection_reason TEXT,
  payment_status TEXT NOT NULL DEFAULT 'not_required' CHECK (
    payment_status IN ('not_required', 'pending', 'escrow_held', 'released', 'refunded', 'failed')
  ),
  amount_paid NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  accepted_at TIMESTAMPTZ,
  collected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_donation_requests_updated_at
  BEFORE UPDATE ON public.donation_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.7 One-Time Collection QR Tokens
CREATE TABLE IF NOT EXISTS public.collection_qr_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES public.donation_requests(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  backup_code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.8 Non-Food Sales Wallets (Strictly Separate From Charity Donations)
CREATE TABLE IF NOT EXISTS public.sales_wallets (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  available_balance NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  pending_escrow NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (pending_escrow >= 0),
  total_earned NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_earned >= 0),
  total_withdrawn NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_withdrawn >= 0),
  payout_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_sales_wallets_updated_at
  BEFORE UPDATE ON public.sales_wallets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_id UUID REFERENCES public.donation_requests(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (
    type IN ('sale_escrow', 'sale_released', 'withdrawal_requested', 'withdrawal_paid', 'refund')
  ),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'cancelled')),
  reference_code TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payout_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  payout_method JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'rejected')),
  admin_notes TEXT,
  processed_by UUID REFERENCES public.profiles(id),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.9 Charitable Money Donations (Strictly Separate Ledger)
CREATE TABLE IF NOT EXISTS public.charity_donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_provider_ref TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  message TEXT DEFAULT '',
  receipt_number TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.10 Notifications, Saved Items, Reviews, Reports, Support Tickets, Logs
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.saved_items (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, donation_id)
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.donation_requests(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (request_id, reviewer_id)
);

CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('donation', 'user', 'organization')),
  target_id UUID NOT NULL,
  reason TEXT NOT NULL,
  description TEXT NOT NULL,
  evidence_path TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  admin_resolution TEXT,
  resolved_by UUID REFERENCES public.profiles(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_on_user', 'resolved', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_support_tickets_updated_at
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.support_ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  attachment_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Auth User Signup Trigger (Never allows self-assigned 'admin')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role TEXT;
  safe_role TEXT;
BEGIN
  requested_role := COALESCE(NEW.raw_user_meta_data->>'role', 'donor');
  IF requested_role IN ('donor', 'receiver') THEN
    safe_role := requested_role;
  ELSE
    safe_role := 'donor';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    safe_role
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.sales_wallets (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    NEW.id,
    'account_registered',
    'profile',
    NEW.id,
    jsonb_build_object('role', safe_role)
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Enable Row Level Security (Default Deny on All Tables)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_qr_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.charity_donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies (Profiles, Organizations, Wallets, Activity, Admin Logs)

-- Profiles: Users read/update own profile; Admins read/update all profiles
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

CREATE POLICY profiles_update_own_or_admin ON public.profiles
  FOR UPDATE USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

-- Organizations: Owner reads/creates/updates own; Approved orgs readable by authenticated users; Admins all
CREATE POLICY organizations_select_policy ON public.organizations
  FOR SELECT USING (
    owner_id = auth.uid()
    OR verification_status = 'approved'
    OR public.is_admin()
  );

CREATE POLICY organizations_insert_own ON public.organizations
  FOR INSERT WITH CHECK (owner_id = auth.uid());

CREATE POLICY organizations_update_own_or_admin ON public.organizations
  FOR UPDATE USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

-- Organization Documents: Private to org owner and Admins
CREATE POLICY org_docs_select_owner_or_admin ON public.organization_documents
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.owner_id = auth.uid()
    )
  );

CREATE POLICY org_docs_insert_owner ON public.organization_documents
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.owner_id = auth.uid()
    )
  );

-- Sales Wallets & Transactions: Owner read-only / Admin read
CREATE POLICY sales_wallets_select_own_or_admin ON public.sales_wallets
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY wallet_tx_select_own_or_admin ON public.wallet_transactions
  FOR SELECT USING (wallet_user_id = auth.uid() OR public.is_admin());

CREATE POLICY payout_req_select_own_or_admin ON public.payout_requests
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- Charity Donations: Donor, target org owner, or Admin
CREATE POLICY charity_donations_select_policy ON public.charity_donations
  FOR SELECT USING (
    donor_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.owner_id = auth.uid()
    )
  );

-- Notifications: Owner only
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Saved Items: Owner only
CREATE POLICY saved_items_all_own ON public.saved_items
  FOR ALL USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Activity Logs: Owner or Admin read; system/owner insert
CREATE POLICY activity_logs_select_own_or_admin ON public.activity_logs
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY activity_logs_insert_own ON public.activity_logs
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- Admin Audit Logs: Admin only
CREATE POLICY admin_audit_logs_admin_only ON public.admin_audit_logs
  FOR ALL USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. Storage Buckets & Avatar Storage Policies
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars', 'avatars', true),
  ('org-documents', 'org-documents', false),
  ('donation-media', 'donation-media', true),
  ('report-evidence', 'report-evidence', false),
  ('ticket-attachments', 'ticket-attachments', false)
ON CONFLICT (id) DO NOTHING;

-- Avatars: Public read, authenticated users manage their own folder (<user_id>/*)
CREATE POLICY avatars_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

CREATE POLICY avatars_owner_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY avatars_owner_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY avatars_owner_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Private KYC / Evidence / Ticket Attachments: Owner folder upload, Owner + Admin read
CREATE POLICY private_docs_owner_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id IN ('org-documents', 'report-evidence', 'ticket-attachments')
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY private_docs_owner_or_admin_select ON storage.objects
  FOR SELECT USING (
    bucket_id IN ('org-documents', 'report-evidence', 'ticket-attachments')
    AND (
      public.is_admin()
      OR (auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text)
    )
  );
