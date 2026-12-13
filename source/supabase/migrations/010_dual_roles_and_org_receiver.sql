-- ============================================================================
-- SURPLUSLY — Dual Roles (Donor <-> Receiver), Individual/Organization Receiver Registration & Permissions
-- ============================================================================

-- 1. Extend profiles with capabilities, receiver_type & active_role
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS can_donate BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS can_receive BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS receiver_type TEXT NOT NULL DEFAULT 'individual',
  ADD COLUMN IF NOT EXISTS active_role TEXT NOT NULL DEFAULT 'donor';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_receiver_type_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_receiver_type_check
  CHECK (receiver_type IN ('individual', 'organization'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_active_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_active_role_check
  CHECK (active_role IN ('donor', 'receiver'));

-- Backfill existing non-admin profiles safely without downgrading any organization verification gate
UPDATE public.profiles p
SET
  can_donate = TRUE,
  can_receive = TRUE,
  receiver_type = CASE
    WHEN p.role = 'receiver' OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.owner_id = p.id)
      THEN 'organization'
    ELSE 'individual'
  END,
  active_role = CASE WHEN p.role = 'receiver' THEN 'receiver' ELSE 'donor' END
WHERE p.role <> 'admin';

-- 2. Extend organizations.org_type to include Charity and Ashram
ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_org_type_check;
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_org_type_check CHECK (
    org_type IN (
      'NGO',
      'Shelter Home',
      'Orphanage',
      'Old Age Home',
      'Community Kitchen',
      'Educational Trust',
      'Religious Charity',
      'Charity',
      'Ashram',
      'Other'
    )
  );

-- 3. Harden profile privilege guards: allow active_role / can_donate / can_receive toggling while blocking admin escalation & org verification bypass
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Forbidden: Account roles cannot be changed by regular users.';
    END IF;
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Forbidden: Account suspension status can only be modified by Administrators.';
    END IF;
    IF NEW.trust_score IS DISTINCT FROM OLD.trust_score THEN
      RAISE EXCEPTION 'Forbidden: Trust scores are system-managed.';
    END IF;
    IF NEW.phone_verified IS DISTINCT FROM OLD.phone_verified THEN
      RAISE EXCEPTION 'Forbidden: Verification flags cannot be modified directly.';
    END IF;
    IF NEW.receiver_type = 'individual' AND OLD.receiver_type = 'organization' AND EXISTS (
      SELECT 1 FROM public.organizations o WHERE o.owner_id = NEW.id
    ) THEN
      RAISE EXCEPTION 'Forbidden: Organization Receiver accounts cannot bypass organization verification.';
    END IF;
    IF NEW.active_role = 'donor' AND NOT COALESCE(NEW.can_donate, FALSE) THEN
      RAISE EXCEPTION 'Enable Donor capability before switching to Donor Dashboard.';
    END IF;
    IF NEW.active_role = 'receiver' AND NOT COALESCE(NEW.can_receive, FALSE) THEN
      RAISE EXCEPTION 'Enable Receiver capability before switching to Receiver Dashboard.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Keep legacy protect_profile_privileged_fields trigger aligned as well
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

-- Ensure inserting an organization locks the profile receiver_type = 'organization' (prevents bypassing verification)
CREATE OR REPLACE FUNCTION public.sync_profile_org_receiver_type()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET
    can_receive = TRUE,
    receiver_type = 'organization'
  WHERE id = NEW.owner_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_org_sync_profile_receiver_type ON public.organizations;
CREATE TRIGGER trg_org_sync_profile_receiver_type
  AFTER INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_org_receiver_type();

-- 4. Update handle_new_user() to support Donor, Individual Receiver, Organization Receiver, & Dual Role
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_account_type TEXT;
  v_requested_role TEXT;
  v_safe_role TEXT;
  v_receiver_type TEXT;
  v_active_role TEXT;
  v_can_donate BOOLEAN;
  v_can_receive BOOLEAN;
  v_org_name TEXT;
  v_org_type TEXT;
  v_reg_no TEXT;
  v_lat DOUBLE PRECISION;
  v_lng DOUBLE PRECISION;
BEGIN
  v_account_type := COALESCE(NEW.raw_user_meta_data->>'account_type', '');
  v_requested_role := COALESCE(NEW.raw_user_meta_data->>'role', 'donor');

  IF v_account_type = 'organization_receiver' THEN
    v_safe_role := 'receiver';
    v_receiver_type := 'organization';
    v_active_role := 'receiver';
    v_can_donate := COALESCE((NEW.raw_user_meta_data->>'can_donate')::boolean, TRUE);
    v_can_receive := TRUE;
  ELSIF v_account_type = 'individual_receiver' THEN
    v_safe_role := 'receiver';
    v_receiver_type := 'individual';
    v_active_role := 'receiver';
    v_can_donate := COALESCE((NEW.raw_user_meta_data->>'can_donate')::boolean, TRUE);
    v_can_receive := TRUE;
  ELSIF v_account_type = 'both' THEN
    v_safe_role := 'donor';
    v_receiver_type := 'individual';
    v_active_role := 'donor';
    v_can_donate := TRUE;
    v_can_receive := TRUE;
  ELSIF v_requested_role = 'receiver' THEN
    v_safe_role := 'receiver';
    v_receiver_type := CASE
      WHEN COALESCE(NEW.raw_user_meta_data->>'receiver_type', 'organization') = 'individual' THEN 'individual'
      ELSE 'organization'
    END;
    v_active_role := 'receiver';
    v_can_donate := COALESCE((NEW.raw_user_meta_data->>'can_donate')::boolean, TRUE);
    v_can_receive := TRUE;
  ELSE
    v_safe_role := 'donor';
    v_receiver_type := 'individual';
    v_active_role := 'donor';
    v_can_donate := TRUE;
    v_can_receive := COALESCE((NEW.raw_user_meta_data->>'can_receive')::boolean, TRUE);
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, role,
    can_donate, can_receive, receiver_type, active_role,
    phone, default_city
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    v_safe_role,
    v_can_donate,
    v_can_receive,
    v_receiver_type,
    v_active_role,
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'phone', '')), ''),
    COALESCE(NEW.raw_user_meta_data->>'default_city', '')
  )
  ON CONFLICT (id) DO NOTHING;

  -- If registering as Organization Receiver with initial details, create Pending/Draft org record (never auto-approved)
  v_org_name := TRIM(COALESCE(NEW.raw_user_meta_data->>'org_name', ''));
  IF v_receiver_type = 'organization' AND v_org_name <> '' THEN
    v_org_type := COALESCE(NEW.raw_user_meta_data->>'org_type', 'NGO');
    IF v_org_type NOT IN (
      'NGO', 'Shelter Home', 'Orphanage', 'Old Age Home',
      'Community Kitchen', 'Educational Trust', 'Religious Charity',
      'Charity', 'Ashram', 'Other'
    ) THEN
      v_org_type := 'Other';
    END IF;

    v_reg_no := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'org_registration_number', '')), '');
    IF v_reg_no IS NULL THEN
      v_reg_no := 'PENDING-' || UPPER(LEFT(NEW.id::text, 8));
    END IF;

    v_lat := CASE
      WHEN TRIM(COALESCE(NEW.raw_user_meta_data->>'org_lat', '')) ~ '^-?\d{1,3}(\.\d+)?$'
        THEN TRIM(NEW.raw_user_meta_data->>'org_lat')::double precision
      ELSE NULL
    END;
    v_lng := CASE
      WHEN TRIM(COALESCE(NEW.raw_user_meta_data->>'org_lng', '')) ~ '^-?\d{1,3}(\.\d+)?$'
        THEN TRIM(NEW.raw_user_meta_data->>'org_lng')::double precision
      ELSE NULL
    END;

    INSERT INTO public.organizations (
      owner_id, name, org_type, registration_number, about,
      authorized_person, official_email, phone, address, pincode,
      latitude, longitude, verification_status, submitted_at
    )
    VALUES (
      NEW.id,
      v_org_name,
      v_org_type,
      v_reg_no,
      COALESCE(NULLIF(NEW.raw_user_meta_data->>'org_description', ''), COALESCE(NEW.raw_user_meta_data->>'org_about', '')),
      COALESCE(NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'org_authorized_person', '')), ''), COALESCE(NEW.raw_user_meta_data->>'full_name', '')),
      COALESCE(NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'org_official_email', '')), ''), COALESCE(NEW.email, '')),
      COALESCE(NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'org_phone', '')), ''), ''),
      COALESCE(NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'org_address', '')), ''), ''),
      COALESCE(NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'org_pincode', '')), ''), '000000'),
      v_lat,
      v_lng,
      'pending',
      NOW()
    )
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.sales_wallets (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    NEW.id,
    'account_registered',
    'profile',
    NEW.id,
    jsonb_build_object(
      'role', v_safe_role,
      'receiver_type', v_receiver_type,
      'can_donate', v_can_donate,
      'can_receive', v_can_receive
    )
  );

  RETURN NEW;
END;
$$;

-- 5. RPC: Safe Role Mode Switcher (Donor <-> Receiver)
CREATE OR REPLACE FUNCTION public.switch_active_role(p_active_role TEXT)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_active_role NOT IN ('donor', 'receiver') THEN
    RAISE EXCEPTION 'Invalid active mode: %. Must be donor or receiver.', p_active_role;
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is unavailable.';
  END IF;

  IF p_active_role = 'donor' AND NOT v_profile.can_donate THEN
    RAISE EXCEPTION 'Donor capability is not enabled on this account.';
  END IF;

  IF p_active_role = 'receiver' AND NOT v_profile.can_receive THEN
    RAISE EXCEPTION 'Receiver capability is not enabled on this account.';
  END IF;

  UPDATE public.profiles
  SET active_role = p_active_role
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'active_role_switched',
    'profile',
    auth.uid(),
    jsonb_build_object('active_role', p_active_role)
  );

  RETURN v_profile;
END;
$$;

-- 6. Update Discovery RPC: allow Individual Receivers & Dual-Role Donors while keeping Organization Receivers gated
CREATE OR REPLACE FUNCTION public.get_available_donations_nearby(
  p_lat DOUBLE PRECISION DEFAULT NULL,
  p_lng DOUBLE PRECISION DEFAULT NULL,
  p_radius_km DOUBLE PRECISION DEFAULT 15.0,
  p_category TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  donor_id UUID,
  category TEXT,
  title TEXT,
  description TEXT,
  quantity_total NUMERIC,
  quantity_remaining NUMERIC,
  quantity_unit TEXT,
  pricing_type TEXT,
  price_amount NUMERIC,
  currency TEXT,
  category_details JSONB,
  pickup_city TEXT,
  pickup_pincode TEXT,
  pickup_timings TEXT,
  status TEXT,
  expires_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  distance_km DOUBLE PRECISION,
  cover_image_path TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_profile public.profiles;
  v_org_lat DOUBLE PRECISION;
  v_org_lng DOUBLE PRECISION;
  v_org_verified BOOLEAN := FALSE;
  v_ref_lat DOUBLE PRECISION;
  v_ref_lng DOUBLE PRECISION;
  v_ref_point GEOGRAPHY;
  v_effective_radius DOUBLE PRECISION;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT p.* INTO v_profile
  FROM public.profiles p
  WHERE p.id = auth.uid();

  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is suspended or missing.';
  END IF;

  v_ref_lat := v_profile.default_lat;
  v_ref_lng := v_profile.default_lng;

  IF v_profile.receiver_type = 'organization' AND v_profile.role <> 'admin' THEN
    SELECT
      (o.verification_status = 'approved'),
      COALESCE(o.latitude, v_ref_lat),
      COALESCE(o.longitude, v_ref_lng)
    INTO v_org_verified, v_org_lat, v_org_lng
    FROM public.organizations o
    WHERE o.owner_id = auth.uid()
    LIMIT 1;

    IF NOT COALESCE(v_org_verified, FALSE) THEN
      RETURN;
    END IF;

    v_ref_lat := v_org_lat;
    v_ref_lng := v_org_lng;
  END IF;

  v_ref_lat := COALESCE(p_lat, v_ref_lat);
  v_ref_lng := COALESCE(p_lng, v_ref_lng);
  v_effective_radius := LEAST(GREATEST(COALESCE(p_radius_km, 15.0), 1.0), 50.0);

  IF v_ref_lat IS NOT NULL AND v_ref_lng IS NOT NULL THEN
    v_ref_point := ST_SetSRID(ST_MakePoint(v_ref_lng, v_ref_lat), 4326)::geography;
  END IF;

  RETURN QUERY
  SELECT
    d.id,
    d.donor_id,
    d.category,
    d.title,
    d.description,
    d.quantity_total,
    d.quantity_remaining,
    d.quantity_unit,
    d.pricing_type,
    d.price_amount,
    d.currency,
    d.category_details,
    d.pickup_city,
    d.pickup_pincode,
    d.pickup_timings,
    d.status,
    d.expires_at,
    d.published_at,
    CASE
      WHEN v_ref_point IS NOT NULL AND d.location IS NOT NULL
        THEN ROUND((ST_Distance(d.location, v_ref_point) / 1000.0)::numeric, 2)::DOUBLE PRECISION
      ELSE NULL
    END AS distance_km,
    (
      SELECT dm.storage_path
      FROM public.donation_media dm
      WHERE dm.donation_id = d.id AND dm.media_type = 'image'
      ORDER BY dm.sort_order ASC, dm.created_at ASC
      LIMIT 1
    ) AS cover_image_path
  FROM public.donations d
  WHERE d.status = 'active'
    AND d.expires_at > NOW()
    AND d.quantity_remaining > 0
    AND (p_category IS NULL OR p_category = '' OR d.category = p_category)
    AND (
      p_search IS NULL
      OR p_search = ''
      OR d.title ILIKE '%' || p_search || '%'
      OR d.description ILIKE '%' || p_search || '%'
      OR d.pickup_city ILIKE '%' || p_search || '%'
    )
    AND (
      v_ref_point IS NULL
      OR (d.location IS NOT NULL AND ST_DWithin(d.location, v_ref_point, v_effective_radius * 1000.0))
    )
  ORDER BY
    CASE WHEN v_ref_point IS NOT NULL AND d.location IS NOT NULL THEN ST_Distance(d.location, v_ref_point) ELSE 0 END ASC,
    d.published_at DESC NULLS LAST,
    d.created_at DESC;
END;
$$;

-- 7. Update Safe Detail RPC: gate Organization Receivers until approved; allow Individual Receivers & Dual-Role Donors
CREATE OR REPLACE FUNCTION public.get_donation_detail_safe(p_donation_id UUID)
RETURNS TABLE (
  id UUID,
  donor_id UUID,
  donor_name TEXT,
  donor_trust_score INTEGER,
  category TEXT,
  title TEXT,
  description TEXT,
  quantity_total NUMERIC,
  quantity_remaining NUMERIC,
  quantity_unit TEXT,
  pricing_type TEXT,
  price_amount NUMERIC,
  currency TEXT,
  category_details JSONB,
  pickup_city TEXT,
  pickup_pincode TEXT,
  pickup_timings TEXT,
  collection_instructions TEXT,
  pickup_address TEXT,
  contact_name TEXT,
  contact_phone TEXT,
  status TEXT,
  expires_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  media_items JSONB,
  my_request_id UUID,
  my_request_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
  v_org_verified BOOLEAN := FALSE;
  v_can_view_pii BOOLEAN := FALSE;
  v_my_req_id UUID;
  v_my_req_status TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = auth.uid();
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is suspended.';
  END IF;

  IF v_profile.receiver_type = 'organization' AND v_profile.role <> 'admin' THEN
    SELECT (o.verification_status = 'approved')
    INTO v_org_verified
    FROM public.organizations o
    WHERE o.owner_id = auth.uid()
    LIMIT 1;

    IF NOT COALESCE(v_org_verified, FALSE) AND NOT EXISTS (
      SELECT 1 FROM public.donations d WHERE d.id = p_donation_id AND d.donor_id = auth.uid()
    ) THEN
      RAISE EXCEPTION 'Verified organization approval required to inspect donation details.';
    END IF;
  END IF;

  SELECT dr.id, dr.status
  INTO v_my_req_id, v_my_req_status
  FROM public.donation_requests dr
  WHERE dr.donation_id = p_donation_id
    AND dr.requester_id = auth.uid()
  ORDER BY dr.created_at DESC
  LIMIT 1;

  v_can_view_pii := public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.donations d WHERE d.id = p_donation_id AND d.donor_id = auth.uid()
    )
    OR v_my_req_status IN ('accepted', 'ready_for_pickup', 'collected');

  RETURN QUERY
  SELECT
    d.id,
    d.donor_id,
    p.full_name AS donor_name,
    p.trust_score AS donor_trust_score,
    d.category,
    d.title,
    d.description,
    d.quantity_total,
    d.quantity_remaining,
    d.quantity_unit,
    d.pricing_type,
    d.price_amount,
    d.currency,
    d.category_details,
    d.pickup_city,
    d.pickup_pincode,
    d.pickup_timings,
    CASE WHEN v_can_view_pii THEN d.collection_instructions ELSE NULL END,
    CASE WHEN v_can_view_pii THEN d.pickup_address ELSE NULL END,
    CASE WHEN v_can_view_pii THEN d.contact_name ELSE NULL END,
    CASE WHEN v_can_view_pii THEN d.contact_phone ELSE NULL END,
    d.status,
    d.expires_at,
    d.published_at,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', dm.id,
            'media_type', dm.media_type,
            'storage_path', dm.storage_path,
            'sort_order', dm.sort_order
          ) ORDER BY dm.sort_order ASC, dm.created_at ASC
        )
        FROM public.donation_media dm
        WHERE dm.donation_id = d.id
      ),
      '[]'::jsonb
    ) AS media_items,
    v_my_req_id,
    v_my_req_status
  FROM public.donations d
  JOIN public.profiles p ON p.id = d.donor_id
  WHERE d.id = p_donation_id
    AND (
      d.donor_id = auth.uid()
      OR public.is_admin()
      OR (d.status IN ('active', 'reserved') AND d.expires_at > NOW())
      OR v_my_req_id IS NOT NULL
    );
END;
$$;

-- 8. Update create_donation_request: support Donor-to-Donor & Individual Receiver while keeping Organization Receiver verification strict
CREATE OR REPLACE FUNCTION public.create_donation_request(
  p_donation_id UUID,
  p_requested_quantity NUMERIC,
  p_beneficiary_count INTEGER,
  p_purpose TEXT,
  p_preferred_pickup_time TEXT,
  p_note TEXT DEFAULT ''
)
RETURNS public.donation_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
  v_org public.organizations;
  v_org_id UUID := NULL;
  v_requester_label TEXT;
  v_donation public.donations;
  v_dup_exists BOOLEAN;
  v_request public.donation_requests;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = auth.uid();
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is not eligible to submit requests.';
  END IF;

  IF NOT v_profile.can_receive AND v_profile.role <> 'receiver' THEN
    RAISE EXCEPTION 'Receiver capability is required to submit donation requests.';
  END IF;

  IF v_profile.receiver_type = 'organization' THEN
    SELECT * INTO v_org
    FROM public.organizations
    WHERE owner_id = auth.uid()
    LIMIT 1;

    IF NOT FOUND OR v_org.verification_status <> 'approved' THEN
      RAISE EXCEPTION 'Your organization must be verified by an Admin before requesting donations.';
    END IF;
    v_org_id := v_org.id;
    v_requester_label := v_org.name;
  ELSE
    v_requester_label := COALESCE(NULLIF(TRIM(v_profile.full_name), ''), 'Individual Receiver');
  END IF;

  IF p_requested_quantity IS NULL OR p_requested_quantity <= 0 THEN
    RAISE EXCEPTION 'Requested quantity must be greater than zero.';
  END IF;

  IF p_beneficiary_count IS NULL OR p_beneficiary_count <= 0 THEN
    RAISE EXCEPTION 'Beneficiary count must be at least 1.';
  END IF;

  IF COALESCE(TRIM(p_purpose), '') = '' THEN
    RAISE EXCEPTION 'Purpose is required.';
  END IF;

  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = p_donation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation listing not found.';
  END IF;

  IF v_donation.donor_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot request your own donation listing.';
  END IF;

  IF v_donation.status <> 'active' THEN
    RAISE EXCEPTION 'This donation is no longer accepting requests (status: %).', v_donation.status;
  END IF;

  IF v_donation.expires_at <= NOW() THEN
    RAISE EXCEPTION 'This donation has expired.';
  END IF;

  IF p_requested_quantity > v_donation.quantity_remaining THEN
    RAISE EXCEPTION 'Requested quantity (% %) exceeds remaining available quantity (% %).',
      p_requested_quantity, v_donation.quantity_unit, v_donation.quantity_remaining, v_donation.quantity_unit;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.donation_requests
    WHERE donation_id = p_donation_id
      AND requester_id = auth.uid()
      AND status IN ('pending', 'accepted', 'ready_for_pickup')
  ) INTO v_dup_exists;

  IF v_dup_exists THEN
    RAISE EXCEPTION 'You already have an active request for this donation.';
  END IF;

  INSERT INTO public.donation_requests (
    donation_id,
    requester_id,
    organization_id,
    requested_quantity,
    beneficiary_count,
    purpose,
    preferred_pickup_time,
    note,
    status
  )
  VALUES (
    p_donation_id,
    auth.uid(),
    v_org_id,
    p_requested_quantity,
    p_beneficiary_count,
    TRIM(p_purpose),
    TRIM(p_preferred_pickup_time),
    COALESCE(TRIM(p_note), ''),
    'pending'
  )
  RETURNING * INTO v_request;

  INSERT INTO public.notifications (user_id, type, title, body, data)
  VALUES (
    v_donation.donor_id,
    'request_received',
    'New Donation Request: ' || v_donation.title,
    v_requester_label || ' requested ' || p_requested_quantity || ' ' || v_donation.quantity_unit || ' for ' || p_beneficiary_count || ' beneficiaries.',
    jsonb_build_object(
      'donation_id', v_donation.id,
      'request_id', v_request.id,
      'organization_id', v_org_id
    )
  );

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'donation_request_submitted',
    'donation_request',
    v_request.id,
    jsonb_build_object('donation_id', v_donation.id, 'requested_quantity', p_requested_quantity)
  );

  RETURN v_request;
END;
$$;

-- 9. Update verify_collection_qr: preserve escrow release & allow Individual / Dual-Role Receivers
CREATE OR REPLACE FUNCTION public.verify_collection_qr(p_token_or_code TEXT)
RETURNS public.collections
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean TEXT;
  v_hash TEXT;
  v_upper_hash TEXT;
  v_profile public.profiles;
  v_org public.organizations;
  v_org_id UUID := NULL;
  v_receiver_label TEXT;
  v_token public.collection_qr_tokens;
  v_req public.donation_requests;
  v_donation public.donations;
  v_collection public.collections;
  v_open_remaining BOOLEAN;
  v_release_amount NUMERIC(12, 2);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  v_clean := TRIM(COALESCE(p_token_or_code, ''));
  IF v_clean = '' THEN
    RAISE EXCEPTION 'Invalid QR token or backup code.';
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = auth.uid();
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is not eligible to verify collections.';
  END IF;

  IF NOT v_profile.can_receive AND v_profile.role <> 'receiver' THEN
    RAISE EXCEPTION 'Forbidden: Receiver capability is required to verify pickup QR codes.';
  END IF;

  IF v_profile.receiver_type = 'organization' THEN
    SELECT * INTO v_org
    FROM public.organizations
    WHERE owner_id = auth.uid()
    LIMIT 1;

    IF NOT FOUND OR v_org.verification_status <> 'approved' THEN
      RAISE EXCEPTION 'Forbidden: Verified organization approval required before collection verification.';
    END IF;
    v_org_id := v_org.id;
    v_receiver_label := v_org.name;
  ELSE
    v_receiver_label := COALESCE(NULLIF(TRIM(v_profile.full_name), ''), 'Verified Receiver');
  END IF;

  v_hash := encode(digest(v_clean, 'sha256'), 'hex');
  v_upper_hash := encode(digest(UPPER(v_clean), 'sha256'), 'hex');

  SELECT * INTO v_token
  FROM public.collection_qr_tokens
  WHERE token_hash = v_hash OR backup_code_hash = v_upper_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid QR code or backup code.';
  END IF;

  IF v_token.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'This QR code has been revoked.';
  END IF;

  IF v_token.used_at IS NOT NULL THEN
    RAISE EXCEPTION 'This QR code has already been used.';
  END IF;

  IF v_token.expires_at <= NOW() THEN
    RAISE EXCEPTION 'This QR code has expired. Ask the donor to issue a new pickup QR.';
  END IF;

  SELECT * INTO v_req
  FROM public.donation_requests
  WHERE id = v_token.request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Authorized request not found.';
  END IF;

  IF v_req.requester_id <> auth.uid() OR (v_req.organization_id IS NOT NULL AND v_org_id IS NOT NULL AND v_req.organization_id <> v_org_id) THEN
    RAISE EXCEPTION 'Forbidden: This QR code belongs to a different receiver.';
  END IF;

  IF v_req.status NOT IN ('accepted', 'ready_for_pickup') THEN
    RAISE EXCEPTION 'Request cannot be collected in status %.', v_req.status;
  END IF;

  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = v_req.donation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent donation not found.';
  END IF;

  IF v_donation.category NOT IN ('food', 'bakery', 'packaged_food')
     AND v_donation.pricing_type = 'low_price'
     AND v_donation.price_amount > 0
     AND v_req.payment_status <> 'escrow_held' THEN
    RAISE EXCEPTION 'Payment verification required in escrow before completing collection for this priced non-food item.';
  END IF;

  UPDATE public.collection_qr_tokens
  SET used_at = NOW(), used_by = auth.uid()
  WHERE id = v_token.id AND used_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This QR code has already been used.';
  END IF;

  UPDATE public.donation_requests
  SET
    status = 'collected',
    collected_at = NOW(),
    collected_by = auth.uid()
  WHERE id = v_req.id;

  INSERT INTO public.collections (
    request_id, donation_id, donor_id, receiver_id, organization_id,
    qr_token_id, collected_quantity, verified_by, verified_at, status
  )
  VALUES (
    v_req.id, v_donation.id, v_donation.donor_id, auth.uid(), v_org_id,
    v_token.id, v_req.requested_quantity, auth.uid(), NOW(), 'verified'
  )
  RETURNING * INTO v_collection;

  IF v_donation.category NOT IN ('food', 'bakery', 'packaged_food')
     AND v_donation.pricing_type = 'low_price'
     AND v_req.payment_status = 'escrow_held'
     AND v_req.amount_paid > 0 THEN
    v_release_amount := v_req.amount_paid;

    INSERT INTO public.sales_wallets (user_id)
    VALUES (v_donation.donor_id)
    ON CONFLICT (user_id) DO NOTHING;

    UPDATE public.sales_wallets
    SET
      pending_escrow = GREATEST(0, pending_escrow - v_release_amount),
      available_balance = available_balance + v_release_amount,
      total_earned = total_earned + v_release_amount
    WHERE user_id = v_donation.donor_id;

    UPDATE public.donation_requests
    SET payment_status = 'released'
    WHERE id = v_req.id;

    INSERT INTO public.wallet_transactions (
      wallet_user_id, request_id, type, amount, status,
      reference_code, notes, idempotency_key, category_snapshot
    )
    VALUES (
      v_donation.donor_id,
      v_req.id,
      'sale_released',
      v_release_amount,
      'credited',
      'REL-' || UPPER(LEFT(v_req.id::text, 8)),
      'Escrow released upon verified QR collection: ' || v_donation.title,
      'release-' || v_req.id::text,
      v_donation.category
    )
    ON CONFLICT (idempotency_key) DO NOTHING;

    INSERT INTO public.notifications (user_id, type, title, body, data)
    VALUES (
      v_donation.donor_id,
      'wallet_credited',
      'Sales Wallet Credited: ₹' || v_release_amount::text,
      'Verified pickup released ₹' || v_release_amount::text || ' from escrow for ' || v_donation.title || '.',
      jsonb_build_object('request_id', v_req.id, 'amount', v_release_amount)
    );

    INSERT INTO public.financial_audit_logs (
      actor_id, action, entity_type, entity_id, amount, previous_status, new_status, details
    )
    VALUES (
      auth.uid(),
      'escrow_released_on_collection',
      'donation_request',
      v_req.id,
      v_release_amount,
      'escrow_held',
      'released',
      jsonb_build_object('donor_id', v_donation.donor_id, 'collection_id', v_collection.id)
    );
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.donation_requests dr
    WHERE dr.donation_id = v_donation.id
      AND dr.id <> v_req.id
      AND dr.status IN ('accepted', 'ready_for_pickup')
  ) INTO v_open_remaining;

  IF v_donation.quantity_remaining = 0 AND NOT v_open_remaining THEN
    UPDATE public.donations
    SET status = 'completed'
    WHERE id = v_donation.id;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, data)
  VALUES
    (
      v_donation.donor_id,
      'qr_collected',
      'Collection Verified: ' || v_donation.title,
      v_receiver_label || ' verified pickup of ' || v_req.requested_quantity || ' ' || v_donation.quantity_unit || '.',
      jsonb_build_object('collection_id', v_collection.id, 'request_id', v_req.id, 'donation_id', v_donation.id)
    ),
    (
      auth.uid(),
      'qr_collected',
      'Pickup Completed: ' || v_donation.title,
      'Verified collection of ' || v_req.requested_quantity || ' ' || v_donation.quantity_unit || ' recorded.',
      jsonb_build_object('collection_id', v_collection.id, 'request_id', v_req.id, 'donation_id', v_donation.id)
    );

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES
    (v_donation.donor_id, 'collection_verified', 'collection', v_collection.id, jsonb_build_object('donation_id', v_donation.id, 'quantity', v_req.requested_quantity)),
    (auth.uid(), 'collection_verified', 'collection', v_collection.id, jsonb_build_object('donation_id', v_donation.id, 'quantity', v_req.requested_quantity));

  RETURN v_collection;
END;
$$;

-- 10. Update Incoming Requests & Collection History labels cleanly for Individual vs Organization Receivers
CREATE OR REPLACE FUNCTION public.get_donor_incoming_requests()
RETURNS TABLE (
  id UUID,
  donation_id UUID,
  donation_title TEXT,
  donation_category TEXT,
  quantity_unit TEXT,
  donation_quantity_remaining NUMERIC,
  donation_status TEXT,
  requester_id UUID,
  organization_id UUID,
  organization_name TEXT,
  organization_type TEXT,
  organization_verification_status TEXT,
  requested_quantity NUMERIC,
  beneficiary_count INTEGER,
  purpose TEXT,
  preferred_pickup_time TEXT,
  note TEXT,
  status TEXT,
  rejection_reason TEXT,
  accepted_at TIMESTAMPTZ,
  ready_for_pickup_at TIMESTAMPTZ,
  responded_at TIMESTAMPTZ,
  collected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  RETURN QUERY
  SELECT
    dr.id,
    dr.donation_id,
    d.title AS donation_title,
    d.category AS donation_category,
    d.quantity_unit,
    d.quantity_remaining AS donation_quantity_remaining,
    d.status AS donation_status,
    dr.requester_id,
    dr.organization_id,
    COALESCE(o.name, NULLIF(TRIM(rp.full_name), ''), 'Individual Receiver') AS organization_name,
    COALESCE(o.org_type, CASE WHEN rp.can_donate THEN 'Individual / Donor' ELSE 'Individual Receiver' END) AS organization_type,
    COALESCE(o.verification_status, 'approved') AS organization_verification_status,
    dr.requested_quantity,
    dr.beneficiary_count,
    dr.purpose,
    dr.preferred_pickup_time,
    dr.note,
    dr.status,
    dr.rejection_reason,
    dr.accepted_at,
    dr.ready_for_pickup_at,
    dr.responded_at,
    dr.collected_at,
    dr.created_at
  FROM public.donation_requests dr
  JOIN public.donations d ON d.id = dr.donation_id
  JOIN public.profiles rp ON rp.id = dr.requester_id
  LEFT JOIN public.organizations o ON o.id = dr.organization_id
  WHERE d.donor_id = auth.uid()
  ORDER BY
    CASE WHEN dr.status = 'pending' THEN 0 ELSE 1 END,
    dr.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_collection_history()
RETURNS TABLE (
  id UUID,
  request_id UUID,
  donation_id UUID,
  donation_title TEXT,
  donation_category TEXT,
  quantity_unit TEXT,
  pickup_city TEXT,
  donor_id UUID,
  donor_name TEXT,
  receiver_id UUID,
  organization_id UUID,
  organization_name TEXT,
  collected_quantity NUMERIC,
  verified_at TIMESTAMPTZ,
  status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.request_id,
    c.donation_id,
    d.title AS donation_title,
    d.category AS donation_category,
    d.quantity_unit,
    d.pickup_city,
    c.donor_id,
    pd.full_name AS donor_name,
    c.receiver_id,
    c.organization_id,
    COALESCE(o.name, NULLIF(TRIM(pr.full_name), ''), 'Individual Receiver') AS organization_name,
    c.collected_quantity,
    c.verified_at,
    c.status
  FROM public.collections c
  JOIN public.donations d ON d.id = c.donation_id
  JOIN public.profiles pd ON pd.id = c.donor_id
  JOIN public.profiles pr ON pr.id = c.receiver_id
  LEFT JOIN public.organizations o ON o.id = c.organization_id
  WHERE
    c.donor_id = auth.uid()
    OR c.receiver_id = auth.uid()
    OR public.is_admin()
  ORDER BY c.verified_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.switch_active_role(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_donor_incoming_requests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_collection_history() TO authenticated;
