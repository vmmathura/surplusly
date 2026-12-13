-- ============================================================================
-- SURPLUSLY — Hotfix 011: Disambiguate PL/pgSQL OUT variable `id` in Discovery & Detail RPCs
-- Root cause: RETURNS TABLE(id UUID, ...) declares `id` as an implicit OUT variable;
-- unaliased `FROM public.profiles WHERE id = auth.uid()` raised PostgreSQL 42702
-- ("column reference 'id' is ambiguous").
-- Safe to run standalone on top of migrations 001-010 (no CASCADE, no data changes).
-- ============================================================================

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

  SELECT p.* INTO v_profile
  FROM public.profiles p
  WHERE p.id = auth.uid();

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

GRANT EXECUTE ON FUNCTION public.get_available_donations_nearby(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_donation_detail_safe(UUID) TO authenticated;
