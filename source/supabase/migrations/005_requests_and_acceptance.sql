-- ============================================================================
-- SURPLUSLY — Stage 7: Receiver Requests, Donor Acceptance & Atomic Reservation
-- ============================================================================

-- 1. Extend donation_requests with beneficiary_count, purpose, responded_at & duplicate prevention
ALTER TABLE public.donation_requests
  ADD COLUMN IF NOT EXISTS beneficiary_count INTEGER CHECK (beneficiary_count IS NULL OR beneficiary_count > 0),
  ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS responded_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_request_per_receiver
  ON public.donation_requests (donation_id, requester_id)
  WHERE status IN ('pending', 'accepted');

-- 2. Verified Receiver Donation Detail RPC (masks exact address & phone until accepted)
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
    OR v_my_req_status IN ('accepted', 'collected');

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

-- 3. Atomic Create Donation Request RPC (Verified Receiver Organizations Only)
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
  v_donation public.donations;
  v_dup_exists BOOLEAN;
  v_request public.donation_requests;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is not eligible to submit requests.';
  END IF;

  IF v_profile.role <> 'receiver' THEN
    RAISE EXCEPTION 'Only verified receiver organizations can submit donation requests.';
  END IF;

  SELECT * INTO v_org
  FROM public.organizations
  WHERE owner_id = auth.uid()
  LIMIT 1;

  IF NOT FOUND OR v_org.verification_status <> 'approved' THEN
    RAISE EXCEPTION 'Your organization must be verified before requesting donations.';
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

  -- Lock parent donation row to prevent race conditions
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
      AND status IN ('pending', 'accepted')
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
    v_org.id,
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
    v_org.name || ' requested ' || p_requested_quantity || ' ' || v_donation.quantity_unit || ' for ' || p_beneficiary_count || ' beneficiaries.',
    jsonb_build_object(
      'donation_id', v_donation.id,
      'request_id', v_request.id,
      'organization_id', v_org.id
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

-- 4. Atomic Donor Acceptance / Rejection RPC (Row-Level Concurrency Lock)
CREATE OR REPLACE FUNCTION public.respond_donation_request(
  p_request_id UUID,
  p_decision TEXT,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.donation_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_req public.donation_requests;
  v_donation public.donations;
  v_new_remaining NUMERIC;
  v_qr_token TEXT;
  v_backup_code TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_decision NOT IN ('accepted', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: %. Must be accepted or rejected.', p_decision;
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
    RAISE EXCEPTION 'Forbidden: You can only respond to requests for your own donations.';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Request cannot be modified because its current status is %.', v_req.status;
  END IF;

  IF p_decision = 'rejected' THEN
    IF COALESCE(TRIM(p_rejection_reason), '') = '' THEN
      RAISE EXCEPTION 'A rejection reason is required.';
    END IF;

    UPDATE public.donation_requests
    SET
      status = 'rejected',
      rejection_reason = TRIM(p_rejection_reason),
      responded_at = NOW()
    WHERE id = p_request_id
    RETURNING * INTO v_req;

    INSERT INTO public.notifications (user_id, type, title, body, data)
    VALUES (
      v_req.requester_id,
      'request_rejected',
      'Request Declined: ' || v_donation.title,
      'Donor declined your request: ' || TRIM(p_rejection_reason),
      jsonb_build_object('donation_id', v_donation.id, 'request_id', v_req.id)
    );

    INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
    VALUES (
      auth.uid(),
      'donation_request_rejected',
      'donation_request',
      v_req.id,
      jsonb_build_object('reason', TRIM(p_rejection_reason))
    );

    RETURN v_req;
  END IF;

  -- Acceptance path: verify listing validity and reserve quantity atomically
  IF v_donation.status NOT IN ('active', 'reserved') THEN
    RAISE EXCEPTION 'Cannot accept request because donation status is %.', v_donation.status;
  END IF;

  IF v_donation.expires_at <= NOW() THEN
    RAISE EXCEPTION 'Cannot accept request because the donation deadline has passed.';
  END IF;

  IF v_donation.quantity_remaining < v_req.requested_quantity THEN
    RAISE EXCEPTION 'Insufficient remaining quantity (% % left, % % requested).',
      v_donation.quantity_remaining, v_donation.quantity_unit, v_req.requested_quantity, v_donation.quantity_unit;
  END IF;

  v_new_remaining := v_donation.quantity_remaining - v_req.requested_quantity;

  UPDATE public.donations
  SET
    quantity_remaining = v_new_remaining,
    status = CASE WHEN v_new_remaining = 0 THEN 'reserved' ELSE status END
  WHERE id = v_donation.id;

  UPDATE public.donation_requests
  SET
    status = 'accepted',
    accepted_at = NOW(),
    responded_at = NOW(),
    rejection_reason = NULL
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  -- Provision single-use collection token placeholder ready for Stage 8 QR handover
  v_qr_token := encode(gen_random_bytes(24), 'hex');
  v_backup_code := UPPER(SUBSTRING(encode(gen_random_bytes(4), 'hex') FROM 1 FOR 6));

  INSERT INTO public.collection_qr_tokens (request_id, token_hash, backup_code, expires_at)
  VALUES (v_req.id, v_qr_token, v_backup_code, v_donation.expires_at)
  ON CONFLICT (request_id) DO NOTHING;

  INSERT INTO public.notifications (user_id, type, title, body, data)
  VALUES (
    v_req.requester_id,
    'request_accepted',
    'Request Accepted: ' || v_donation.title,
    'Pickup details are now unlocked for ' || v_req.requested_quantity || ' ' || v_donation.quantity_unit || '.',
    jsonb_build_object('donation_id', v_donation.id, 'request_id', v_req.id)
  );

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'donation_request_accepted',
    'donation_request',
    v_req.id,
    jsonb_build_object('donation_id', v_donation.id, 'reserved_quantity', v_req.requested_quantity)
  );

  RETURN v_req;
END;
$$;

-- 5. Cancel Request RPC (Atomically releases reserved quantity back if accepted)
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

  IF v_req.status NOT IN ('pending', 'accepted') THEN
    RAISE EXCEPTION 'Cannot cancel a request with status %.', v_req.status;
  END IF;

  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = v_req.donation_id
  FOR UPDATE;

  IF v_req.status = 'accepted' AND FOUND THEN
    UPDATE public.donations
    SET
      quantity_remaining = LEAST(quantity_total, quantity_remaining + v_req.requested_quantity),
      status = CASE
        WHEN status = 'reserved' AND expires_at > NOW() THEN 'active'
        ELSE status
      END
    WHERE id = v_donation.id;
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

-- 6. Donor Incoming Requests Feed RPC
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

-- 7. Receiver My Requests Feed RPC (Unlocks pickup_address & contact_phone ONLY when accepted/collected)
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
    CASE WHEN dr.status IN ('accepted', 'collected') THEN d.pickup_address ELSE NULL END,
    CASE WHEN dr.status IN ('accepted', 'collected') THEN d.contact_name ELSE NULL END,
    CASE WHEN dr.status IN ('accepted', 'collected') THEN d.contact_phone ELSE NULL END,
    CASE WHEN dr.status IN ('accepted', 'collected') THEN d.collection_instructions ELSE NULL END,
    dr.requested_quantity,
    dr.beneficiary_count,
    dr.purpose,
    dr.preferred_pickup_time,
    dr.note,
    dr.status,
    dr.rejection_reason,
    dr.accepted_at,
    dr.responded_at,
    dr.collected_at,
    dr.created_at
  FROM public.donation_requests dr
  JOIN public.donations d ON d.id = dr.donation_id
  WHERE dr.requester_id = auth.uid()
  ORDER BY dr.created_at DESC;
END;
$$;
