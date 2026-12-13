-- ============================================================================
-- SURPLUSLY — Stage 11: Admin Analytics, Moderation, Trust & Safety, Security Hardening
-- ============================================================================

-- 1. Security Audit Fix: Prevent Non-Admin Privilege Escalation on profiles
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
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileged_columns();

-- 2. Security Audit Fix: Enforce Append-Only Immutability on admin_audit_logs
CREATE OR REPLACE FUNCTION public.prevent_admin_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Admin audit logs are append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_audit_immutable ON public.admin_audit_logs;
CREATE TRIGGER trg_admin_audit_immutable
  BEFORE UPDATE OR DELETE ON public.admin_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_admin_audit_mutation();

-- 3. Trust & Safety Reports RLS & Duplicate Prevention
DROP POLICY IF EXISTS reports_select_own_or_admin ON public.reports;
CREATE POLICY reports_select_own_or_admin ON public.reports
  FOR SELECT USING (reporter_id = auth.uid() OR public.is_admin());

CREATE UNIQUE INDEX IF NOT EXISTS uniq_open_report_per_target
  ON public.reports (reporter_id, target_type, target_id)
  WHERE status IN ('open', 'investigating');

CREATE INDEX IF NOT EXISTS idx_reports_status_created
  ON public.reports (status, created_at DESC);

-- 4. RPC: Submit Safety Report (Authenticated users, Duplicate Guard, Private Evidence Check)
CREATE OR REPLACE FUNCTION public.submit_safety_report(
  p_target_type TEXT,
  p_target_id UUID,
  p_reason TEXT,
  p_description TEXT,
  p_evidence_path TEXT DEFAULT NULL
)
RETURNS public.reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
  v_don public.donations;
  v_org public.organizations;
  v_dup BOOLEAN;
  v_report public.reports;
  v_admin RECORD;
  v_clean_evidence TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Suspended or missing accounts cannot submit reports.';
  END IF;

  IF p_target_type NOT IN ('donation', 'user', 'organization') THEN
    RAISE EXCEPTION 'Invalid report target type: %.', p_target_type;
  END IF;

  IF COALESCE(TRIM(p_reason), '') = '' THEN
    RAISE EXCEPTION 'Report reason is required.';
  END IF;

  IF LENGTH(TRIM(COALESCE(p_description, ''))) < 10 THEN
    RAISE EXCEPTION 'Please provide at least 10 characters explaining the issue.';
  END IF;

  -- Prevent self-reporting
  IF p_target_type = 'user' AND p_target_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot report your own account.';
  ELSIF p_target_type = 'donation' THEN
    SELECT * INTO v_don FROM public.donations WHERE id = p_target_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Reported donation listing not found.';
    END IF;
    IF v_don.donor_id = auth.uid() THEN
      RAISE EXCEPTION 'You cannot report your own donation listing.';
    END IF;
  ELSIF p_target_type = 'organization' THEN
    SELECT * INTO v_org FROM public.organizations WHERE id = p_target_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Reported organization not found.';
    END IF;
    IF v_org.owner_id = auth.uid() THEN
      RAISE EXCEPTION 'You cannot report your own organization.';
    END IF;
  END IF;

  -- Verify evidence path belongs strictly to reporter folder in private bucket
  v_clean_evidence := NULLIF(TRIM(COALESCE(p_evidence_path, '')), '');
  IF v_clean_evidence IS NOT NULL AND SPLIT_PART(v_clean_evidence, '/', 1) <> auth.uid()::text THEN
    RAISE EXCEPTION 'Invalid evidence storage path.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.reports r
    WHERE r.reporter_id = auth.uid()
      AND r.target_type = p_target_type
      AND r.target_id = p_target_id
      AND r.status IN ('open', 'investigating')
  ) INTO v_dup;

  IF v_dup THEN
    RAISE EXCEPTION 'You already have an open safety report for this item under review.';
  END IF;

  INSERT INTO public.reports (
    reporter_id, target_type, target_id, reason, description, evidence_path, status
  )
  VALUES (
    auth.uid(),
    p_target_type,
    p_target_id,
    TRIM(p_reason),
    TRIM(p_description),
    v_clean_evidence,
    'open'
  )
  RETURNING * INTO v_report;

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'safety_report_submitted',
    p_target_type,
    p_target_id,
    jsonb_build_object('report_id', v_report.id, 'reason', v_report.reason)
  );

  FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'admin' AND is_suspended = FALSE LOOP
    INSERT INTO public.notifications (
      user_id, type, category, title, body, data, action_url, dedup_key
    )
    VALUES (
      v_admin.id,
      'security_report_opened',
      'security',
      'New Safety Report: ' || v_report.reason,
      'A ' || p_target_type || ' report was submitted and awaits Admin review.',
      jsonb_build_object('report_id', v_report.id, 'target_type', p_target_type),
      '/admin',
      'rpt-admin-' || v_report.id::text || '-' || v_admin.id::text
    )
    ON CONFLICT (user_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;
  END LOOP;

  RETURN v_report;
END;
$$;

-- 5. Admin RPC: Reports Queue (Masks reporter personal details/email)
CREATE OR REPLACE FUNCTION public.get_admin_reports_queue()
RETURNS TABLE (
  id UUID,
  reporter_alias TEXT,
  target_type TEXT,
  target_id UUID,
  target_label TEXT,
  reason TEXT,
  description TEXT,
  evidence_path TEXT,
  status TEXT,
  admin_resolution TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    'Reporter #' || UPPER(LEFT(r.reporter_id::text, 6)) AS reporter_alias,
    r.target_type,
    r.target_id,
    CASE
      WHEN r.target_type = 'donation' THEN COALESCE((SELECT d.title FROM public.donations d WHERE d.id = r.target_id), 'Donation ' || LEFT(r.target_id::text, 8))
      WHEN r.target_type = 'organization' THEN COALESCE((SELECT o.name FROM public.organizations o WHERE o.id = r.target_id), 'Org ' || LEFT(r.target_id::text, 8))
      ELSE COALESCE((SELECT p.full_name FROM public.profiles p WHERE p.id = r.target_id), 'User ' || LEFT(r.target_id::text, 8))
    END AS target_label,
    r.reason,
    r.description,
    r.evidence_path,
    r.status,
    r.admin_resolution,
    r.resolved_at,
    r.created_at
  FROM public.reports r
  ORDER BY
    CASE WHEN r.status = 'open' THEN 0 WHEN r.status = 'investigating' THEN 1 ELSE 2 END,
    r.created_at DESC
  LIMIT 100;
END;
$$;

-- 6. Admin RPC: Resolve / Investigate / Dismiss Safety Report
CREATE OR REPLACE FUNCTION public.admin_resolve_report(
  p_report_id UUID,
  p_status TEXT,
  p_admin_resolution TEXT DEFAULT NULL
)
RETURNS public.reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_report public.reports;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  IF p_status NOT IN ('investigating', 'resolved', 'dismissed') THEN
    RAISE EXCEPTION 'Invalid report status: %.', p_status;
  END IF;

  IF p_status IN ('resolved', 'dismissed') AND COALESCE(TRIM(p_admin_resolution), '') = '' THEN
    RAISE EXCEPTION 'Resolution notes are required when resolving or dismissing a report.';
  END IF;

  SELECT * INTO v_report
  FROM public.reports
  WHERE id = p_report_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Safety report not found.';
  END IF;

  UPDATE public.reports
  SET
    status = p_status,
    admin_resolution = NULLIF(TRIM(COALESCE(p_admin_resolution, '')), ''),
    resolved_by = CASE WHEN p_status IN ('resolved', 'dismissed') THEN auth.uid() ELSE NULL END,
    resolved_at = CASE WHEN p_status IN ('resolved', 'dismissed') THEN NOW() ELSE NULL END
  WHERE id = p_report_id
  RETURNING * INTO v_report;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'report_' || p_status,
    'report',
    v_report.id,
    jsonb_build_object(
      'target_type', v_report.target_type,
      'target_id', v_report.target_id,
      'resolution', v_report.admin_resolution
    )
  );

  INSERT INTO public.notifications (
    user_id, type, category, title, body, data, action_url, dedup_key
  )
  VALUES (
    v_report.reporter_id,
    'security_report_update',
    'security',
    'Safety Report Update: ' || INITCAP(p_status),
    CASE
      WHEN p_status = 'investigating' THEN 'Our Trust & Safety team is investigating your report (' || v_report.reason || ').'
      ELSE 'Your report (' || v_report.reason || ') is now ' || p_status || ': ' || COALESCE(v_report.admin_resolution, '')
    END,
    jsonb_build_object('report_id', v_report.id, 'status', p_status),
    '/dashboard',
    'rpt-upd-' || v_report.id::text || '-' || p_status
  )
  ON CONFLICT (user_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;

  RETURN v_report;
END;
$$;

-- 7. Admin RPC: Suspend or Reinstate Account
CREATE OR REPLACE FUNCTION public.admin_set_user_restriction(
  p_user_id UUID,
  p_is_suspended BOOLEAN,
  p_reason TEXT
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Administrators cannot suspend or restrict their own account.';
  END IF;

  IF COALESCE(TRIM(p_reason), '') = '' THEN
    RAISE EXCEPTION 'A clear administrative reason is required.';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  UPDATE public.profiles
  SET is_suspended = p_is_suspended
  WHERE id = p_user_id
  RETURNING * INTO v_target;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    CASE WHEN p_is_suspended THEN 'user_suspended' ELSE 'user_reinstated' END,
    'profile',
    p_user_id,
    jsonb_build_object('reason', TRIM(p_reason), 'target_role', v_target.role)
  );

  RETURN v_target;
END;
$$;

-- 8. Admin RPCs: Donation Moderation Queue & Action
CREATE OR REPLACE FUNCTION public.get_admin_moderation_donations()
RETURNS TABLE (
  id UUID,
  title TEXT,
  category TEXT,
  pricing_type TEXT,
  price_amount NUMERIC,
  quantity_total NUMERIC,
  quantity_remaining NUMERIC,
  quantity_unit TEXT,
  pickup_city TEXT,
  status TEXT,
  is_duplicate_flagged BOOLEAN,
  donor_id UUID,
  donor_name TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  RETURN QUERY
  SELECT
    d.id,
    d.title,
    d.category,
    d.pricing_type,
    d.price_amount,
    d.quantity_total,
    d.quantity_remaining,
    d.quantity_unit,
    d.pickup_city,
    d.status,
    d.is_duplicate_flagged,
    d.donor_id,
    p.full_name AS donor_name,
    d.expires_at,
    d.created_at
  FROM public.donations d
  JOIN public.profiles p ON p.id = d.donor_id
  ORDER BY d.is_duplicate_flagged DESC, d.created_at DESC
  LIMIT 100;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_moderate_donation(
  p_donation_id UUID,
  p_decision TEXT,
  p_reason TEXT
)
RETURNS public.donations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_don public.donations;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  IF p_decision NOT IN ('approve', 'flag_duplicate', 'remove') THEN
    RAISE EXCEPTION 'Invalid moderation decision: %.', p_decision;
  END IF;

  IF p_decision IN ('flag_duplicate', 'remove') AND COALESCE(TRIM(p_reason), '') = '' THEN
    RAISE EXCEPTION 'Moderation reason is required when flagging or removing a listing.';
  END IF;

  SELECT * INTO v_don FROM public.donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation listing not found.';
  END IF;

  IF p_decision = 'approve' THEN
    UPDATE public.donations
    SET
      is_duplicate_flagged = FALSE,
      status = CASE WHEN status = 'pending_review' AND expires_at > NOW() THEN 'active' ELSE status END
    WHERE id = p_donation_id
    RETURNING * INTO v_don;
  ELSIF p_decision = 'flag_duplicate' THEN
    UPDATE public.donations
    SET is_duplicate_flagged = TRUE
    WHERE id = p_donation_id
    RETURNING * INTO v_don;
  ELSE
    UPDATE public.donations
    SET status = 'removed'
    WHERE id = p_donation_id
    RETURNING * INTO v_don;

    UPDATE public.collection_qr_tokens t
    SET revoked_at = NOW()
    FROM public.donation_requests dr
    WHERE t.request_id = dr.id
      AND dr.donation_id = p_donation_id
      AND t.used_at IS NULL;

    UPDATE public.donation_requests
    SET status = 'cancelled'
    WHERE donation_id = p_donation_id
      AND status IN ('pending', 'accepted', 'ready_for_pickup');
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'donation_' || p_decision,
    'donation',
    p_donation_id,
    jsonb_build_object('reason', TRIM(COALESCE(p_reason, '')), 'title', v_don.title)
  );

  INSERT INTO public.notifications (
    user_id, type, category, title, body, data, action_url, dedup_key
  )
  VALUES (
    v_don.donor_id,
    CASE WHEN p_decision = 'remove' THEN 'donation_cancelled' ELSE 'security_moderation_update' END,
    CASE WHEN p_decision = 'remove' THEN 'donations' ELSE 'security' END,
    'Admin Moderation Update: ' || v_don.title,
    'Listing "' || v_don.title || '" moderation action: ' || REPLACE(p_decision, '_', ' ') || CASE WHEN COALESCE(TRIM(p_reason), '') <> '' THEN ' (' || TRIM(p_reason) || ')' ELSE '' END,
    jsonb_build_object('donation_id', v_don.id),
    '/donations',
    'don-mod-' || v_don.id::text || '-' || p_decision || '-' || TO_CHAR(NOW(), 'YYYYMMDDHH24MI')
  )
  ON CONFLICT (user_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;

  RETURN v_don;
END;
$$;

-- 9. Admin RPC: Real Database-Driven Overview Metrics & Privacy-Safe Analytics
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_overview(p_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days INTEGER;
  v_since TIMESTAMPTZ;
  v_result JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  v_days := GREATEST(1, LEAST(COALESCE(p_days, 30), 365));
  v_since := NOW() - (v_days || ' days')::interval;

  SELECT jsonb_build_object(
    'window_days', v_days,
    'generated_at', NOW(),
    'metrics', jsonb_build_object(
      'total_users', (SELECT COUNT(*) FROM public.profiles),
      'donor_count', (SELECT COUNT(*) FROM public.profiles WHERE role = 'donor'),
      'receiver_count', (SELECT COUNT(*) FROM public.profiles WHERE role = 'receiver'),
      'admin_count', (SELECT COUNT(*) FROM public.profiles WHERE role = 'admin'),
      'suspended_users', (SELECT COUNT(*) FROM public.profiles WHERE is_suspended = TRUE),
      'pending_org_verifications', (SELECT COUNT(*) FROM public.organizations WHERE verification_status IN ('pending', 'under_review')),
      'approved_orgs', (SELECT COUNT(*) FROM public.organizations WHERE verification_status = 'approved'),
      'active_donations', (SELECT COUNT(*) FROM public.donations WHERE status IN ('active', 'reserved')),
      'completed_donations', (SELECT COUNT(*) FROM public.donations WHERE status = 'completed'),
      'expired_donations', (SELECT COUNT(*) FROM public.donations WHERE status = 'expired'),
      'cancelled_donations', (SELECT COUNT(*) FROM public.donations WHERE status IN ('cancelled', 'removed')),
      'total_requests', (SELECT COUNT(*) FROM public.donation_requests WHERE created_at >= v_since),
      'successful_collections', (SELECT COUNT(*) FROM public.collections WHERE verified_at >= v_since),
      'non_food_paid_total', COALESCE((SELECT SUM(amount) FROM public.non_food_payments WHERE status = 'succeeded' AND created_at >= v_since), 0),
      'pending_escrow_total', COALESCE((SELECT SUM(pending_escrow) FROM public.sales_wallets), 0),
      'pending_withdrawals_count', (SELECT COUNT(*) FROM public.payout_requests WHERE status IN ('pending', 'processing')),
      'pending_withdrawals_amount', COALESCE((SELECT SUM(amount) FROM public.payout_requests WHERE status IN ('pending', 'processing')), 0),
      'open_reports_count', (SELECT COUNT(*) FROM public.reports WHERE status IN ('open', 'investigating')),
      'food_donations_count', (SELECT COUNT(*) FROM public.donations WHERE category IN ('food', 'bakery', 'packaged_food') AND created_at >= v_since),
      'non_food_donations_count', (SELECT COUNT(*) FROM public.donations WHERE category NOT IN ('food', 'bakery', 'packaged_food') AND created_at >= v_since)
    ),
    'activity_series', COALESCE((
      SELECT jsonb_agg(row_to_json(t) ORDER BY t.day)
      FROM (
        SELECT
          TO_CHAR(d.day, 'YYYY-MM-DD') AS day,
          COALESCE((SELECT COUNT(*) FROM public.donations don WHERE DATE_TRUNC('day', don.created_at) = d.day), 0) AS donations_created,
          COALESCE((SELECT COUNT(*) FROM public.collections col WHERE DATE_TRUNC('day', col.verified_at) = d.day), 0) AS collections_verified
        FROM GENERATE_SERIES(
          DATE_TRUNC('day', NOW() - (LEAST(v_days, 30) - 1 || ' days')::interval),
          DATE_TRUNC('day', NOW()),
          INTERVAL '1 day'
        ) AS d(day)
      ) t
    ), '[]'::jsonb),
    'category_breakdown', COALESCE((
      SELECT jsonb_agg(row_to_json(c) ORDER BY c.count DESC)
      FROM (
        SELECT category, COUNT(*)::integer AS count
        FROM public.donations
        WHERE created_at >= v_since
        GROUP BY category
      ) c
    ), '[]'::jsonb),
    'geo_activity', COALESCE((
      SELECT jsonb_agg(row_to_json(g) ORDER BY g.donations_count DESC)
      FROM (
        SELECT
          COALESCE(NULLIF(TRIM(d.pickup_city), ''), 'Unspecified') AS city,
          COUNT(DISTINCT d.id)::integer AS donations_count,
          COUNT(DISTINCT col.id)::integer AS collections_count
        FROM public.donations d
        LEFT JOIN public.collections col ON col.donation_id = d.id AND col.verified_at >= v_since
        WHERE d.created_at >= v_since
        GROUP BY COALESCE(NULLIF(TRIM(d.pickup_city), ''), 'Unspecified')
        LIMIT 12
      ) g
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_safety_report(TEXT, UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_reports_queue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolve_report(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_restriction(UUID, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_moderation_donations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_moderate_donation(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_overview(INTEGER) TO authenticated;
