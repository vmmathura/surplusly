-- ============================================================================
-- SURPLUSLY — Stage 5: Organization Registration & Manual Document Verification
-- ============================================================================

-- 1. Extend organizations table with 'under_review' status & timestamps
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

ALTER TABLE public.organizations
  DROP CONSTRAINT IF EXISTS organizations_verification_status_check;

ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_verification_status_check CHECK (
    verification_status IN ('draft', 'pending', 'under_review', 'approved', 'rejected')
  );

-- 2. Trigger: Populate PostGIS geography point and strictly forbid self-verification
CREATE OR REPLACE FUNCTION public.enforce_organization_verification_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  -- Keep PostGIS point synchronized with coordinates
  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
    NEW.location := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  ELSE
    NEW.location := NULL;
  END IF;

  -- Non-admins can NEVER auto-verify or mark under_review themselves
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.verification_status NOT IN ('draft', 'pending') THEN
        NEW.verification_status := 'pending';
      END IF;
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.reviewed_at := NULL;
      NEW.rejection_reason := NULL;
      IF NEW.verification_status = 'pending' AND NEW.submitted_at IS NULL THEN
        NEW.submitted_at := NOW();
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.verification_status IN ('under_review', 'approved') THEN
        RAISE EXCEPTION 'Cannot modify organization details while status is %.', OLD.verification_status;
      END IF;

      IF NEW.verification_status NOT IN ('draft', 'pending') THEN
        NEW.verification_status := 'pending';
      END IF;

      -- Clear prior rejection / verification metadata on owner edit or resubmission
      IF NEW.verification_status = 'pending' THEN
        NEW.submitted_at := NOW();
        NEW.rejection_reason := NULL;
      END IF;

      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.reviewed_at := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_organization_verification_rules ON public.organizations;
CREATE TRIGGER trg_enforce_organization_verification_rules
  BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_organization_verification_rules();

-- 3. Allow org owners to update/delete their own documents while editable (draft/pending/rejected)
CREATE POLICY org_docs_update_owner ON public.organization_documents
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id
        AND o.owner_id = auth.uid()
        AND o.verification_status IN ('draft', 'pending', 'rejected')
    )
  );

CREATE POLICY org_docs_delete_owner ON public.organization_documents
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id
        AND o.owner_id = auth.uid()
        AND o.verification_status IN ('draft', 'pending', 'rejected')
    )
  );

-- Allow org owners to remove/replace files in their own org-documents folder
CREATE POLICY private_docs_owner_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'org-documents'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 4. Admin-Only Atomic Verification Review RPC
CREATE OR REPLACE FUNCTION public.admin_review_organization(
  p_org_id UUID,
  p_decision TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org public.organizations;
  v_has_gov BOOLEAN;
  v_has_auth BOOLEAN;
  v_notif_title TEXT;
  v_notif_body TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  IF p_decision NOT IN ('under_review', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid verification decision: %', p_decision;
  END IF;

  SELECT * INTO v_org
  FROM public.organizations
  WHERE id = p_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found.';
  END IF;

  IF p_decision = 'rejected' AND COALESCE(TRIM(p_reason), '') = '' THEN
    RAISE EXCEPTION 'A rejection reason is required when rejecting an organization.';
  END IF;

  IF p_decision = 'approved' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.organization_documents
      WHERE organization_id = p_org_id AND doc_type = 'gov_registration'
    ) INTO v_has_gov;

    SELECT EXISTS (
      SELECT 1 FROM public.organization_documents
      WHERE organization_id = p_org_id AND doc_type = 'authorization_proof'
    ) INTO v_has_auth;

    IF NOT (v_has_gov AND v_has_auth) THEN
      RAISE EXCEPTION 'Cannot approve: Government Registration Certificate and Authorization Proof are required.';
    END IF;
  END IF;

  UPDATE public.organizations
  SET
    verification_status = p_decision,
    rejection_reason = CASE WHEN p_decision = 'rejected' THEN TRIM(p_reason) ELSE NULL END,
    verified_by = CASE WHEN p_decision = 'approved' THEN auth.uid() ELSE NULL END,
    verified_at = CASE WHEN p_decision = 'approved' THEN NOW() ELSE NULL END,
    reviewed_at = NOW()
  WHERE id = p_org_id
  RETURNING * INTO v_org;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'organization_' || p_decision,
    'organization',
    p_org_id,
    jsonb_build_object(
      'organization_name', v_org.name,
      'decision', p_decision,
      'reason', p_reason
    )
  );

  INSERT INTO public.activity_logs (user_id, action_type, entity_type, entity_id, metadata)
  VALUES (
    v_org.owner_id,
    'organization_verification_' || p_decision,
    'organization',
    p_org_id,
    jsonb_build_object('status', p_decision)
  );

  IF p_decision = 'approved' THEN
    v_notif_title := 'Organization Verified';
    v_notif_body := v_org.name || ' is now verified. You can receive 15 km alerts and claim donations.';
  ELSIF p_decision = 'under_review' THEN
    v_notif_title := 'Verification Under Review';
    v_notif_body := 'An admin is currently reviewing documents for ' || v_org.name || '.';
  ELSE
    v_notif_title := 'Verification Rejected';
    v_notif_body := v_org.name || ' requires updates: ' || TRIM(p_reason);
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, data)
  VALUES (
    v_org.owner_id,
    'verification_' || p_decision,
    v_notif_title,
    v_notif_body,
    jsonb_build_object('organization_id', p_org_id, 'status', p_decision)
  );

  RETURN v_org;
END;
$$;
