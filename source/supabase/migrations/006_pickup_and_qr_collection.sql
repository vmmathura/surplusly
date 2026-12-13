-- ============================================================================
-- SURPLUSLY — Stage 8: Pickup Coordination, Single-Use QR & Collection History
-- ============================================================================

-- 1. Extend donation_requests for 'ready_for_pickup' status & collection audit
ALTER TABLE public.donation_requests
  ADD COLUMN IF NOT EXISTS ready_for_pickup_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS collected_by UUID REFERENCES public.profiles(id);

ALTER TABLE public.donation_requests
  DROP CONSTRAINT IF EXISTS donation_requests_status_check;

ALTER TABLE public.donation_requests
  ADD CONSTRAINT donation_requests_status_check CHECK (
    status IN ('pending', 'accepted', 'ready_for_pickup', 'rejected', 'cancelled', 'collected', 'expired')
  );

DROP INDEX IF EXISTS uniq_active_request_per_receiver;
CREATE UNIQUE INDEX uniq_active_request_per_receiver
  ON public.donation_requests (donation_id, requester_id)
  WHERE status IN ('pending', 'accepted', 'ready_for_pickup');

-- 2. Harden collection_qr_tokens (store SHA-256 hashes only + revocation support)
ALTER TABLE public.collection_qr_tokens
  ADD COLUMN IF NOT EXISTS backup_code_hash TEXT,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

ALTER TABLE public.collection_qr_tokens
  ALTER COLUMN backup_code DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_collection_qr_backup_hash
  ON public.collection_qr_tokens(backup_code_hash);

-- 3. Collections History Table (1 row per verified pickup)
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES public.donation_requests(id) ON DELETE RESTRICT,
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE RESTRICT,
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  qr_token_id UUID NOT NULL UNIQUE REFERENCES public.collection_qr_tokens(id) ON DELETE RESTRICT,
  collected_quantity NUMERIC(10, 2) NOT NULL CHECK (collected_quantity > 0),
  verified_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collections_donor ON public.collections(donor_id, verified_at DESC);
CREATE INDEX IF NOT EXISTS idx_collections_receiver ON public.collections(receiver_id, verified_at DESC);

ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS collections_select_participant_or_admin ON public.collections;
CREATE POLICY collections_select_participant_or_admin ON public.collections
  FOR SELECT USING (
    donor_id = auth.uid()
    OR receiver_id = auth.uid()
    OR public.is_admin()
  );

-- 4. Update Stage 7 helper RPCs to include 'ready_for_pickup'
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
  v_role TEXT;
  v_suspended BOOLEAN;
  v_org_verified BOOLEAN := FALSE;
  v_can_view_pii BOOLEAN := FALSE;
  v_my_req_id UUID;
  v_my_req_status TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT p.role, p.is_suspended
  INTO v_role, v_suspended
  FROM public.profiles p
  WHERE p.id = auth.uid();

  IF v_suspended THEN
    RAISE EXCEPTION 'Account is suspended.';
  END IF;

  IF v_role = 'receiver' THEN
    SELECT (o.verification_status = 'approved')
    INTO v_org_verified
    FROM public.organizations o
    WHERE o.owner_id = auth.uid()
    LIMIT 1;

    IF NOT COALESCE(v_org_verified, FALSE) THEN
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

DROP FUNCTION IF EXISTS public.get_receiver_my_requests();

CREATE OR REPLACE FUNCTION public.get_receiver_my_requests()
RETURNS TABLE (
  id UUID,
  donation_id UUID,
  donation_title TEXT,
  donation_category TEXT,
  quantity_unit TEXT,
  pickup_city TEXT,
  pickup_timings TEXT,
  expires_at TIMESTAMPTZ,
  pickup_address TEXT,
  contact_name TEXT,
  contact_phone TEXT,
  collection_instructions TEXT,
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
    d.pickup_city,
    d.pickup_timings,
    d.expires_at,
    CASE WHEN dr.status IN ('accepted', 'ready_for_pickup', 'collected') THEN d.pickup_address ELSE NULL END,
    CASE WHEN dr.status IN ('accepted', 'ready_for_pickup', 'collected') THEN d.contact_name ELSE NULL END,
    CASE WHEN dr.status IN ('accepted', 'ready_for_pickup', 'collected') THEN d.contact_phone ELSE NULL END,
    CASE WHEN dr.status IN ('accepted', 'ready_for_pickup', 'collected') THEN d.collection_instructions ELSE NULL END,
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
  WHERE dr.requester_id = auth.uid()
  ORDER BY dr.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_receiver_my_requests() TO authenticated;

-- Also allow cancelling when status is 'accepted' or 'ready_for_pickup'
CREATE OR REPLACE FUNCTION public.cancel_donation_request(p_request_id UUID)
RETURNS public.donation_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.donation_requests;
  v_donation public.donations;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_req
  FROM public.donation_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found.';
  END IF;

  IF v_req.requester_id <> auth.uid() THEN
    RAISE EXCEPTION 'Forbidden: You can only cancel your own requests.';
  END IF;

  IF v_req.status NOT IN ('pending', 'accepted', 'ready_for_pickup') THEN
    RAISE EXCEPTION 'Cannot cancel a request with status %.', v_req.status;
  END IF;

  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = v_req.donation_id
  FOR UPDATE;

  IF v_req.status IN ('accepted', 'ready_for_pickup') AND FOUND THEN
    UPDATE public.donations
    SET
      quantity_remaining = LEAST(quantity_total, quantity_remaining + v_req.requested_quantity),
      status = CASE
        WHEN status = 'reserved' AND expires_at > NOW() THEN 'active'
        ELSE status
      END
    WHERE id = v_donation.id;

    UPDATE public.collection_qr_tokens
    SET revoked_at = NOW()
    WHERE request_id = p_request_id AND used_at IS NULL;
  END IF;

  UPDATE public.donation_requests
  SET status = 'cancelled'
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'donation_request_cancelled',
    'donation_request',
    v_req.id,
    jsonb_build_object('donation_id', v_req.donation_id)
  );

  RETURN v_req;
END;
$$;

-- 5. Donor RPC: Mark Pickup Ready & Issue Single-Use Hashed QR Token
CREATE OR REPLACE FUNCTION public.mark_pickup_ready_and_issue_qr(p_request_id UUID)
RETURNS TABLE (
  request_id UUID,
  qr_token TEXT,
  backup_code TEXT,
  expires_at TIMESTAMPTZ,
  ready_for_pickup_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_req public.donation_requests;
  v_donation public.donations;
  v_raw_token TEXT;
  v_raw_backup TEXT;
  v_token_hash TEXT;
  v_backup_hash TEXT;
  v_expires TIMESTAMPTZ;
  v_was_accepted BOOLEAN;
  v_ready_at TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_req
  FROM public.donation_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation request not found.';
  END IF;

  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = v_req.donation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent donation not found.';
  END IF;

  IF v_donation.donor_id <> auth.uid() THEN
    RAISE EXCEPTION 'Forbidden: Only the owning donor can mark pickup ready and issue a QR pass.';
  END IF;

  IF v_req.status NOT IN ('accepted', 'ready_for_pickup') THEN
    RAISE EXCEPTION 'Only accepted requests can be marked Ready for Pickup (current status: %).', v_req.status;
  END IF;

  IF v_donation.expires_at <= NOW() THEN
    RAISE EXCEPTION 'Cannot mark pickup ready because the donation has expired.';
  END IF;

  v_was_accepted := (v_req.status = 'accepted');
  v_ready_at := COALESCE(v_req.ready_for_pickup_at, NOW());

  -- Generate unpredictable 256-bit QR token + 8-char backup code; store SHA-256 hashes only
  v_raw_token := 'SLYQR-' || encode(gen_random_bytes(32), 'hex');
  v_raw_backup := 'SLY-' || UPPER(SUBSTRING(encode(gen_random_bytes(4), 'hex') FROM 1 FOR 6));
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');
  v_backup_hash := encode(digest(UPPER(v_raw_backup), 'sha256'), 'hex');
  v_expires := LEAST(v_donation.expires_at, NOW() + INTERVAL '24 hours');

  INSERT INTO public.collection_qr_tokens (
    request_id,
    token_hash,
    backup_code,
    backup_code_hash,
    expires_at,
    used_at,
    used_by,
    revoked_at
  )
  VALUES (
    v_req.id,
    v_token_hash,
    NULL,
    v_backup_hash,
    v_expires,
    NULL,
    NULL,
    NULL
  )
  ON CONFLICT (request_id) DO UPDATE
  SET
    token_hash = EXCLUDED.token_hash,
    backup_code = NULL,
    backup_code_hash = EXCLUDED.backup_code_hash,
    expires_at = EXCLUDED.expires_at,
    used_at = NULL,
    used_by = NULL,
    revoked_at = NULL
  WHERE public.collection_qr_tokens.used_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cannot reissue QR token because this request has already been collected.';
  END IF;

  UPDATE public.donation_requests
  SET
    status = 'ready_for_pickup',
    ready_for_pickup_at = v_ready_at
  WHERE id = v_req.id;

  IF v_was_accepted THEN
    INSERT INTO public.notifications (user_id, type, title, body, data)
    VALUES (
      v_req.requester_id,
      'pickup_ready',
      'Ready for Pickup: ' || v_donation.title,
      'Your pickup is ready in ' || v_donation.pickup_city || '. Scan the donor QR code on arrival to verify collection.',
      jsonb_build_object('donation_id', v_donation.id, 'request_id', v_req.id)
    );

    INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
    VALUES (
      auth.uid(),
      'pickup_marked_ready',
      'donation_request',
      v_req.id,
      jsonb_build_object('donation_id', v_donation.id)
    );
  END IF;

  RETURN QUERY SELECT v_req.id, v_raw_token, v_raw_backup, v_expires, v_ready_at;
END;
$$;

-- 6. Receiver Atomic QR Verification RPC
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
  v_token public.collection_qr_tokens;
  v_req public.donation_requests;
  v_donation public.donations;
  v_collection public.collections;
  v_open_remaining BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  v_clean := TRIM(COALESCE(p_token_or_code, ''));
  IF v_clean = '' THEN
    RAISE EXCEPTION 'Invalid QR token or backup code.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is not eligible to verify collections.';
  END IF;

  IF v_profile.role <> 'receiver' THEN
    RAISE EXCEPTION 'Forbidden: Only authorized receiver organizations can verify pickup QR codes.';
  END IF;

  SELECT * INTO v_org
  FROM public.organizations
  WHERE owner_id = auth.uid()
  LIMIT 1;

  IF NOT FOUND OR v_org.verification_status <> 'approved' THEN
    RAISE EXCEPTION 'Forbidden: Verified organization approval required before collection verification.';
  END IF;

  v_hash := encode(digest(v_clean, 'sha256'), 'hex');
  v_upper_hash := encode(digest(UPPER(v_clean), 'sha256'), 'hex');

  -- Lock token row atomically to prevent concurrent replay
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

  IF v_req.requester_id <> auth.uid() OR (v_req.organization_id IS NOT NULL AND v_req.organization_id <> v_org.id) THEN
    RAISE EXCEPTION 'Forbidden: This QR code belongs to a different receiver organization.';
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

  -- Mark single-use token consumed
  UPDATE public.collection_qr_tokens
  SET
    used_at = NOW(),
    used_by = auth.uid()
  WHERE id = v_token.id AND used_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This QR code has already been used.';
  END IF;

  -- Mark request collected
  UPDATE public.donation_requests
  SET
    status = 'collected',
    collected_at = NOW(),
    collected_by = auth.uid()
  WHERE id = v_req.id;

  -- Insert immutable collection record (UNIQUE constraint on request_id & qr_token_id)
  INSERT INTO public.collections (
    request_id,
    donation_id,
    donor_id,
    receiver_id,
    organization_id,
    qr_token_id,
    collected_quantity,
    verified_by,
    verified_at,
    status
  )
  VALUES (
    v_req.id,
    v_donation.id,
    v_donation.donor_id,
    auth.uid(),
    v_org.id,
    v_token.id,
    v_req.requested_quantity,
    auth.uid(),
    NOW(),
    'verified'
  )
  RETURNING * INTO v_collection;

  -- Complete donation if no remaining stock and no other open accepted/ready requests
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

  -- Notify Donor & Receiver once
  INSERT INTO public.notifications (user_id, type, title, body, data)
  VALUES
    (
      v_donation.donor_id,
      'qr_collected',
      'Collection Verified: ' || v_donation.title,
      v_org.name || ' verified pickup of ' || v_req.requested_quantity || ' ' || v_donation.quantity_unit || '.',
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
    (
      v_donation.donor_id,
      'collection_verified',
      'collection',
      v_collection.id,
      jsonb_build_object('donation_id', v_donation.id, 'quantity', v_req.requested_quantity)
    ),
    (
      auth.uid(),
      'collection_verified',
      'collection',
      v_collection.id,
      jsonb_build_object('donation_id', v_donation.id, 'quantity', v_req.requested_quantity)
    );

  RETURN v_collection;
END;
$$;

-- 7. Collection History RPC (Donor, Receiver, or Admin)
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
    dp.full_name AS donor_name,
    c.receiver_id,
    c.organization_id,
    COALESCE(o.name, 'Verified Organization') AS organization_name,
    c.collected_quantity,
    c.verified_at,
    c.status
  FROM public.collections c
  JOIN public.donations d ON d.id = c.donation_id
  JOIN public.profiles dp ON dp.id = c.donor_id
  LEFT JOIN public.organizations o ON o.id = c.organization_id
  WHERE
    c.donor_id = auth.uid()
    OR c.receiver_id = auth.uid()
    OR public.is_admin()
  ORDER BY c.verified_at DESC;
END;
$$;

DROP FUNCTION IF EXISTS public.get_donor_incoming_requests();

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
    COALESCE(o.name, 'Receiver Organization') AS organization_name,
    COALESCE(o.org_type, 'Organization') AS organization_type,
    COALESCE(o.verification_status, 'pending') AS organization_verification_status,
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
  LEFT JOIN public.organizations o ON o.id = dr.organization_id
  WHERE d.donor_id = auth.uid()
  ORDER BY
    CASE WHEN dr.status = 'pending' THEN 0 ELSE 1 END,
    dr.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_donor_incoming_requests() TO authenticated;
