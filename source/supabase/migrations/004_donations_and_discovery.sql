-- ============================================================================
-- SURPLUSLY — Stage 6: Donations, Media, Integrity Triggers & 15km Discovery
-- ============================================================================

-- 1. Donations RLS Policies (Owner & Admin write/manage; Discovery uses safe RPC)
CREATE POLICY donations_insert_own ON public.donations
  FOR INSERT WITH CHECK (
    donor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_suspended = FALSE
    )
  );

CREATE POLICY donations_update_own_or_admin ON public.donations
  FOR UPDATE USING (
    donor_id = auth.uid() OR public.is_admin()
  )
  WITH CHECK (
    donor_id = auth.uid() OR public.is_admin()
  );

CREATE POLICY donations_delete_own_draft ON public.donations
  FOR DELETE USING (
    donor_id = auth.uid() AND status = 'draft'
  );

-- 2. Donation Media Table RLS & Storage Bucket Policies
CREATE POLICY donation_media_select_policy ON public.donation_media
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.donations d
      WHERE d.id = donation_id
        AND (
          d.donor_id = auth.uid()
          OR d.status IN ('active', 'reserved', 'completed')
        )
    )
  );

CREATE POLICY donation_media_insert_own ON public.donation_media
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.donations d
      WHERE d.id = donation_id AND d.donor_id = auth.uid()
    )
  );

CREATE POLICY donation_media_delete_own ON public.donation_media
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.donations d
      WHERE d.id = donation_id
        AND d.donor_id = auth.uid()
        AND d.status IN ('draft', 'active', 'pending_review')
    )
  );

CREATE POLICY donation_media_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'donation-media');

CREATE POLICY donation_media_owner_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'donation-media'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY donation_media_owner_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'donation-media'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. Integrity Trigger on Donations (PostGIS point + Food Always Free + Expiry Guard)
CREATE OR REPLACE FUNCTION public.enforce_donation_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  -- Sync PostGIS location point
  IF NEW.pickup_lat IS NOT NULL AND NEW.pickup_lng IS NOT NULL THEN
    NEW.location := ST_SetSRID(ST_MakePoint(NEW.pickup_lng, NEW.pickup_lat), 4326)::geography;
  END IF;

  -- Food, Bakery, Packaged Food MUST always be free
  IF NEW.category IN ('food', 'bakery', 'packaged_food') THEN
    NEW.pricing_type := 'free';
    NEW.price_amount := 0;
  END IF;

  -- Cannot publish an expired donation
  IF NEW.status = 'active' AND NEW.expires_at <= NOW() THEN
    RAISE EXCEPTION 'Cannot publish a donation whose deadline has already passed.';
  END IF;

  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status <> 'active') THEN
    IF NEW.published_at IS NULL THEN
      NEW.published_at := NOW();
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF OLD.status IN ('completed', 'cancelled', 'expired', 'removed') THEN
      RAISE EXCEPTION 'Cannot edit a donation with status %.', OLD.status;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_donation_integrity ON public.donations;
CREATE TRIGGER trg_enforce_donation_integrity
  BEFORE INSERT OR UPDATE ON public.donations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_donation_integrity();

-- 4. Publish Donation RPC (Validates, detects duplicates, notifies verified orgs <= 15 km)
CREATE OR REPLACE FUNCTION public.publish_donation_listing(p_donation_id UUID)
RETURNS public.donations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_donation public.donations;
  v_dup_exists BOOLEAN;
  v_org RECORD;
  v_notified_count INTEGER := 0;
BEGIN
  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = p_donation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation not found.';
  END IF;

  IF v_donation.donor_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: You can only publish your own donations.';
  END IF;

  IF v_donation.expires_at <= NOW() THEN
    RAISE EXCEPTION 'Availability deadline must be in the future before publishing.';
  END IF;

  IF v_donation.quantity_remaining <= 0 THEN
    RAISE EXCEPTION 'Remaining quantity must be greater than zero.';
  END IF;

  -- Duplicate listing check (same donor, same category, identical normalized title while active)
  SELECT EXISTS (
    SELECT 1 FROM public.donations d
    WHERE d.donor_id = v_donation.donor_id
      AND d.id <> v_donation.id
      AND d.category = v_donation.category
      AND LOWER(TRIM(d.title)) = LOWER(TRIM(v_donation.title))
      AND d.status IN ('active', 'reserved')
  ) INTO v_dup_exists;

  UPDATE public.donations
  SET
    status = 'active',
    is_duplicate_flagged = v_dup_exists,
    published_at = COALESCE(published_at, NOW())
  WHERE id = p_donation_id
  RETURNING * INTO v_donation;

  -- Broadcast real match notifications to all verified organizations within 15 km
  IF v_donation.location IS NOT NULL THEN
    FOR v_org IN
      SELECT
        o.id,
        o.owner_id,
        o.name,
        ROUND((ST_Distance(o.location, v_donation.location) / 1000.0)::numeric, 2) AS dist_km
      FROM public.organizations o
      WHERE o.verification_status = 'approved'
        AND o.owner_id <> v_donation.donor_id
        AND o.location IS NOT NULL
        AND ST_DWithin(o.location, v_donation.location, 15000.0)
    LOOP
      INSERT INTO public.notifications (user_id, type, title, body, data)
      VALUES (
        v_org.owner_id,
        'nearby_donation_match',
        'New Surplus Within 15 km: ' || v_donation.title,
        v_donation.quantity_remaining || ' ' || v_donation.quantity_unit || ' available in ' || v_donation.pickup_city || ' (' || v_org.dist_km || ' km away).',
        jsonb_build_object(
          'donation_id', v_donation.id,
          'category', v_donation.category,
          'distance_km', v_org.dist_km
        )
      );
      v_notified_count := v_notified_count + 1;
    END LOOP;
  END IF;

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    v_donation.donor_id,
    'donation_published',
    'donation',
    v_donation.id,
    jsonb_build_object(
      'category', v_donation.category,
      'notified_orgs_count', v_notified_count
    )
  );

  RETURN v_donation;
END;
$$;

-- 5. Safe Receiver Discovery RPC (Masks exact pickup_address & contact_phone, enforces 15 km verified org matching)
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
  v_role TEXT;
  v_suspended BOOLEAN;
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

  SELECT p.role, p.is_suspended, p.default_lat, p.default_lng
  INTO v_role, v_suspended, v_org_lat, v_org_lng
  FROM public.profiles p
  WHERE p.id = auth.uid();

  IF v_suspended THEN
    RAISE EXCEPTION 'Account is suspended.';
  END IF;

  IF v_role = 'receiver' THEN
    SELECT
      (o.verification_status = 'approved'),
      COALESCE(o.latitude, v_org_lat),
      COALESCE(o.longitude, v_org_lng)
    INTO v_org_verified, v_ref_lat, v_ref_lng
    FROM public.organizations o
    WHERE o.owner_id = auth.uid()
    LIMIT 1;

    -- Unverified receiver organizations cannot query the restricted discovery feed
    IF NOT COALESCE(v_org_verified, FALSE) THEN
      RETURN;
    END IF;
  ELSE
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
    AND d.quantity_remaining > 0
    AND d.expires_at > NOW()
    AND (p_category IS NULL OR p_category = '' OR d.category = p_category)
    AND (
      p_search IS NULL OR p_search = ''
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
    d.expires_at ASC;
END;
$$;
