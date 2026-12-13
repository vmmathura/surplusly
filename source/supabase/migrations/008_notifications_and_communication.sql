-- ============================================================================
-- SURPLUSLY — Stage 10: Notifications, Preferences, Event Triggers & Realtime
-- ============================================================================

-- 1. Extend notifications table with category, read timestamp, navigation route & dedup key
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'security',
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS action_url TEXT,
  ADD COLUMN IF NOT EXISTS dedup_key TEXT;

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_category_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_category_check
  CHECK (category IN ('donations', 'requests', 'pickup', 'organization', 'wallet', 'security'));

CREATE UNIQUE INDEX IF NOT EXISTS uniq_notifications_user_dedup
  ON public.notifications (user_id, dedup_key)
  WHERE dedup_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
  ON public.notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_category
  ON public.notifications (user_id, category, created_at DESC);

-- Backfill category and action_url for existing notifications
UPDATE public.notifications
SET
  category = CASE
    WHEN type IN ('nearby_donation_match', 'donation_expiring_soon', 'donation_expired', 'donation_cancelled') THEN 'donations'
    WHEN type LIKE 'request_%' THEN 'requests'
    WHEN type IN ('pickup_ready', 'qr_collected', 'collection_status') THEN 'pickup'
    WHEN type LIKE 'verification_%' THEN 'organization'
    WHEN type IN ('wallet_credited', 'payout_updated', 'non_food_payment_succeeded', 'non_food_payment_failed', 'non_food_payment_refunded', 'withdrawal_requested') THEN 'wallet'
    ELSE 'security'
  END,
  read_at = CASE WHEN is_read AND read_at IS NULL THEN created_at ELSE read_at END;

-- 2. Dedicated Notification Preferences Table (User Ownership + Locked Security Alerts)
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  donations_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  requests_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  pickup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  organization_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  wallet_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  security_enabled BOOLEAN NOT NULL DEFAULT TRUE CHECK (security_enabled = TRUE),
  email_digest BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notif_prefs_select_own_or_admin ON public.notification_preferences;
CREATE POLICY notif_prefs_select_own_or_admin ON public.notification_preferences
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS notif_prefs_insert_own ON public.notification_preferences;
CREATE POLICY notif_prefs_insert_own ON public.notification_preferences
  FOR INSERT WITH CHECK (user_id = auth.uid() AND security_enabled = TRUE);

DROP POLICY IF EXISTS notif_prefs_update_own ON public.notification_preferences;
CREATE POLICY notif_prefs_update_own ON public.notification_preferences
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND security_enabled = TRUE);

-- Backfill preferences for all existing profiles
INSERT INTO public.notification_preferences (user_id)
SELECT id FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.provision_notification_preferences()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profile_provision_notif_prefs ON public.profiles;
CREATE TRIGGER trg_profile_provision_notif_prefs
  AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.provision_notification_preferences();

-- 3. Guard notification updates: regular users can only change is_read & read_at
CREATE OR REPLACE FUNCTION public.guard_notification_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.user_id <> OLD.user_id
       OR NEW.type <> OLD.type
       OR NEW.category <> OLD.category
       OR NEW.title <> OLD.title
       OR NEW.body <> OLD.body THEN
      RAISE EXCEPTION 'Only read status can be updated on notifications.';
    END IF;
  END IF;

  IF NEW.is_read = TRUE AND OLD.is_read = FALSE THEN
    NEW.read_at = COALESCE(NEW.read_at, NOW());
  ELSIF NEW.is_read = FALSE THEN
    NEW.read_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_notification_update ON public.notifications;
CREATE TRIGGER trg_guard_notification_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_notification_update();

-- 4. Central BEFORE INSERT trigger: classify category, enforce Food Always Free, check preferences, set action_url
CREATE OR REPLACE FUNCTION public.normalize_and_filter_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefs public.notification_preferences;
  v_cat TEXT;
  v_donation_cat TEXT;
  v_donation_pricing TEXT;
BEGIN
  -- Infer category from type when default or missing
  v_cat := CASE
    WHEN NEW.type IN ('nearby_donation_match', 'donation_expiring_soon', 'donation_expired', 'donation_cancelled') THEN 'donations'
    WHEN NEW.type IN ('request_received', 'request_accepted', 'request_rejected', 'request_cancelled') THEN 'requests'
    WHEN NEW.type IN ('pickup_ready', 'qr_collected', 'collection_status') THEN 'pickup'
    WHEN NEW.type LIKE 'verification_%' THEN 'organization'
    WHEN NEW.type IN (
      'wallet_credited',
      'payout_updated',
      'non_food_payment_succeeded',
      'non_food_payment_failed',
      'non_food_payment_refunded',
      'withdrawal_requested'
    ) THEN 'wallet'
    WHEN NEW.type LIKE 'security_%' THEN 'security'
    ELSE COALESCE(NULLIF(NEW.category, ''), 'security')
  END;
  NEW.category := v_cat;

  -- Enforce Food Always Free: never emit wallet/payment notifications for food items
  IF v_cat = 'wallet' AND (NEW.data ? 'donation_id') THEN
    SELECT d.category, d.pricing_type INTO v_donation_cat, v_donation_pricing
    FROM public.donations d
    WHERE d.id = (NEW.data->>'donation_id')::uuid;

    IF v_donation_cat IN ('food', 'bakery', 'packaged_food') OR v_donation_pricing = 'free' THEN
      RETURN NULL;
    END IF;
  END IF;

  -- Default action_url when not explicitly provided
  IF COALESCE(TRIM(NEW.action_url), '') = '' THEN
    NEW.action_url := CASE
      WHEN NEW.type = 'nearby_donation_match' AND (NEW.data ? 'donation_id')
        THEN '/discover/' || (NEW.data->>'donation_id')
      WHEN NEW.type IN ('donation_expiring_soon', 'donation_expired', 'donation_cancelled')
        THEN '/donations'
      WHEN NEW.type IN ('request_received', 'request_cancelled') THEN '/requests/incoming'
      WHEN NEW.type IN ('request_accepted', 'request_rejected') THEN '/requests'
      WHEN NEW.type = 'pickup_ready' THEN '/pickup/scan'
      WHEN NEW.type IN ('qr_collected', 'collection_status') THEN '/collections'
      WHEN NEW.type = 'verification_submitted_admin' THEN '/admin'
      WHEN NEW.type LIKE 'verification_%' THEN '/organization/status'
      WHEN NEW.type IN ('withdrawal_requested', 'payout_updated') THEN '/wallet/withdraw'
      WHEN v_cat = 'wallet' THEN '/wallet'
      ELSE '/settings'
    END;
  END IF;

  -- Check recipient preferences (security notifications are never suppressed)
  SELECT * INTO v_prefs
  FROM public.notification_preferences
  WHERE user_id = NEW.user_id;

  IF FOUND THEN
    IF v_cat = 'donations' AND NOT v_prefs.donations_enabled THEN RETURN NULL; END IF;
    IF v_cat = 'requests' AND NOT v_prefs.requests_enabled THEN RETURN NULL; END IF;
    IF v_cat = 'pickup' AND NOT v_prefs.pickup_enabled THEN RETURN NULL; END IF;
    IF v_cat = 'organization' AND NOT v_prefs.organization_enabled THEN RETURN NULL; END IF;
    IF v_cat = 'wallet' AND NOT v_prefs.wallet_enabled THEN RETURN NULL; END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_and_filter_notification ON public.notifications;
CREATE TRIGGER trg_normalize_and_filter_notification
  BEFORE INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.normalize_and_filter_notification();

-- 5. Server-side Idempotent Notification Emitter (Never trusted from client)
CREATE OR REPLACE FUNCTION public.emit_notification_internal(
  p_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_body TEXT,
  p_data JSONB DEFAULT '{}'::jsonb,
  p_action_url TEXT DEFAULT NULL,
  p_dedup_key TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, data, action_url, dedup_key)
  VALUES (p_user_id, p_type, p_title, p_body, COALESCE(p_data, '{}'::jsonb), p_action_url, p_dedup_key)
  ON CONFLICT (user_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;
END;
$$;

-- 6. Event-Driven Database Triggers for Complete Stage 10 Coverage

-- 6a. Donations cancelled / expired
CREATE OR REPLACE FUNCTION public.on_donation_status_notify()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req RECORD;
BEGIN
  IF NEW.status IN ('cancelled', 'expired', 'removed') AND OLD.status IS DISTINCT FROM NEW.status THEN
    PERFORM public.emit_notification_internal(
      NEW.donor_id,
      CASE WHEN NEW.status = 'expired' THEN 'donation_expired' ELSE 'donation_cancelled' END,
      'Listing ' || INITCAP(NEW.status) || ': ' || NEW.title,
      'Your donation listing "' || NEW.title || '" is now ' || NEW.status || '.',
      jsonb_build_object('donation_id', NEW.id, 'status', NEW.status),
      '/donations',
      'don-owner-' || NEW.id::text || '-' || NEW.status
    );

    FOR v_req IN
      SELECT DISTINCT requester_id
      FROM public.donation_requests
      WHERE donation_id = NEW.id
        AND status IN ('pending', 'accepted', 'ready_for_pickup')
    LOOP
      PERFORM public.emit_notification_internal(
        v_req.requester_id,
        'donation_cancelled',
        'Listing Unavailable: ' || NEW.title,
        'The donor listing "' || NEW.title || '" is no longer available (' || NEW.status || ').',
        jsonb_build_object('donation_id', NEW.id, 'status', NEW.status),
        '/requests',
        'don-req-' || NEW.id::text || '-' || NEW.status || '-' || v_req.requester_id::text
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_donations_status_notify ON public.donations;
CREATE TRIGGER trg_donations_status_notify
  AFTER UPDATE OF status ON public.donations
  FOR EACH ROW EXECUTE FUNCTION public.on_donation_status_notify();

-- 6b. Request cancelled -> notify Donor
CREATE OR REPLACE FUNCTION public.on_request_cancelled_notify()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_donation public.donations;
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    SELECT * INTO v_donation FROM public.donations WHERE id = NEW.donation_id;
    IF FOUND THEN
      PERFORM public.emit_notification_internal(
        v_donation.donor_id,
        'request_cancelled',
        'Request Cancelled: ' || v_donation.title,
        'A receiver cancelled their request for ' || NEW.requested_quantity || ' ' || v_donation.quantity_unit || '.',
        jsonb_build_object('donation_id', v_donation.id, 'request_id', NEW.id),
        '/requests/incoming',
        'req-cancelled-' || NEW.id::text
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_requests_cancelled_notify ON public.donation_requests;
CREATE TRIGGER trg_requests_cancelled_notify
  AFTER UPDATE OF status ON public.donation_requests
  FOR EACH ROW EXECUTE FUNCTION public.on_request_cancelled_notify();

-- 6c. Organization verification submitted -> notify owner & admins
CREATE OR REPLACE FUNCTION public.on_organization_submitted_notify()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin RECORD;
BEGIN
  IF NEW.verification_status = 'pending'
     AND OLD.verification_status IN ('draft', 'rejected') THEN
    PERFORM public.emit_notification_internal(
      NEW.owner_id,
      'verification_submitted',
      'Verification Submitted: ' || NEW.name,
      'Your documents were submitted for manual Admin review.',
      jsonb_build_object('organization_id', NEW.id, 'status', 'pending'),
      '/organization/status',
      'org-sub-' || NEW.id::text || '-' || COALESCE(NEW.submitted_at::text, NOW()::text)
    );

    FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'admin' AND is_suspended = FALSE LOOP
      PERFORM public.emit_notification_internal(
        v_admin.id,
        'verification_submitted_admin',
        'Pending Org Verification: ' || NEW.name,
        NEW.org_type || ' submitted verification documents for review.',
        jsonb_build_object('organization_id', NEW.id),
        '/admin',
        'org-sub-admin-' || NEW.id::text || '-' || v_admin.id::text || '-' || COALESCE(NEW.submitted_at::text, NOW()::text)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_org_submitted_notify ON public.organizations;
CREATE TRIGGER trg_org_submitted_notify
  AFTER UPDATE OF verification_status ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.on_organization_submitted_notify();

-- 6d. Non-food payment settled / failed / refunded -> notify payer & donor (Food Always Free enforced)
CREATE OR REPLACE FUNCTION public.on_non_food_payment_notify()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_donation public.donations;
BEGIN
  SELECT * INTO v_donation FROM public.donations WHERE id = NEW.donation_id;
  IF NOT FOUND OR v_donation.category IN ('food', 'bakery', 'packaged_food') OR v_donation.pricing_type <> 'low_price' THEN
    RETURN NEW;
  END IF;

  IF (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    IF NEW.status = 'succeeded' THEN
      PERFORM public.emit_notification_internal(
        NEW.payer_id,
        'non_food_payment_succeeded',
        'Escrow Payment Confirmed: ₹' || NEW.amount::text,
        'Escrow held for ' || v_donation.title || '. Present pickup QR to release funds.',
        jsonb_build_object('donation_id', NEW.donation_id, 'request_id', NEW.request_id, 'payment_id', NEW.id),
        '/wallet',
        'nfp-payer-ok-' || NEW.id::text
      );
      PERFORM public.emit_notification_internal(
        NEW.donor_id,
        'non_food_payment_succeeded',
        'Buyer Payment Held in Escrow: ₹' || NEW.amount::text,
        'Buyer completed escrow payment for ' || v_donation.title || '. Releases upon QR handover.',
        jsonb_build_object('donation_id', NEW.donation_id, 'request_id', NEW.request_id, 'payment_id', NEW.id),
        '/wallet',
        'nfp-donor-ok-' || NEW.id::text
      );
    ELSIF NEW.status = 'failed' THEN
      PERFORM public.emit_notification_internal(
        NEW.payer_id,
        'non_food_payment_failed',
        'Payment Declined: ' || v_donation.title,
        COALESCE(NEW.failure_reason, 'Payment did not succeed. Please retry checkout.'),
        jsonb_build_object('donation_id', NEW.donation_id, 'request_id', NEW.request_id, 'payment_id', NEW.id),
        '/wallet',
        'nfp-fail-' || NEW.id::text
      );
    ELSIF NEW.status = 'refunded' THEN
      PERFORM public.emit_notification_internal(
        NEW.payer_id,
        'non_food_payment_refunded',
        'Refund Processed: ₹' || NEW.amount::text,
        'Escrow payment for ' || v_donation.title || ' has been refunded.',
        jsonb_build_object('donation_id', NEW.donation_id, 'request_id', NEW.request_id, 'payment_id', NEW.id),
        '/wallet/transactions',
        'nfp-ref-payer-' || NEW.id::text
      );
      PERFORM public.emit_notification_internal(
        NEW.donor_id,
        'non_food_payment_refunded',
        'Escrow Payment Refunded: ₹' || NEW.amount::text,
        'Payment for ' || v_donation.title || ' was refunded by Admin.',
        jsonb_build_object('donation_id', NEW.donation_id, 'request_id', NEW.request_id, 'payment_id', NEW.id),
        '/wallet/transactions',
        'nfp-ref-donor-' || NEW.id::text
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_non_food_payment_notify ON public.non_food_payments;
CREATE TRIGGER trg_non_food_payment_notify
  AFTER INSERT OR UPDATE OF status ON public.non_food_payments
  FOR EACH ROW EXECUTE FUNCTION public.on_non_food_payment_notify();

-- 6e. Withdrawal requested -> notify requester
CREATE OR REPLACE FUNCTION public.on_payout_requested_notify()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.emit_notification_internal(
    NEW.user_id,
    'withdrawal_requested',
    'Withdrawal Requested: ₹' || NEW.amount::text,
    'Payout of ₹' || NEW.amount::text || ' to ' || COALESCE(NULLIF(NEW.masked_destination, ''), 'selected method') || ' is pending Admin confirmation.',
    jsonb_build_object('payout_id', NEW.id, 'amount', NEW.amount),
    '/wallet/withdraw',
    'wdr-requested-' || NEW.id::text
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payout_requested_notify ON public.payout_requests;
CREATE TRIGGER trg_payout_requested_notify
  AFTER INSERT ON public.payout_requests
  FOR EACH ROW EXECUTE FUNCTION public.on_payout_requested_notify();

-- 6f. Security updates (role / suspension changes) -> always delivered
CREATE OR REPLACE FUNCTION public.on_profile_security_notify()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
    PERFORM public.emit_notification_internal(
      NEW.id,
      'security_account_status',
      CASE WHEN NEW.is_suspended THEN 'Security Alert: Account Suspended' ELSE 'Security Alert: Account Reinstated' END,
      CASE WHEN NEW.is_suspended THEN 'Your account access has been restricted by Platform Administration.' ELSE 'Your account access has been restored.' END,
      jsonb_build_object('is_suspended', NEW.is_suspended),
      '/settings',
      'sec-susp-' || NEW.id::text || '-' || NEW.is_suspended::text || '-' || TO_CHAR(NOW(), 'YYYYMMDDHH24MI')
    );
  ELSIF NEW.role IS DISTINCT FROM OLD.role THEN
    PERFORM public.emit_notification_internal(
      NEW.id,
      'security_role_changed',
      'Security Alert: Account Role Updated',
      'Your account role was updated to ' || NEW.role || '.',
      jsonb_build_object('role', NEW.role),
      '/profile',
      'sec-role-' || NEW.id::text || '-' || NEW.role || '-' || TO_CHAR(NOW(), 'YYYYMMDDHH24MI')
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profile_security_notify ON public.profiles;
CREATE TRIGGER trg_profile_security_notify
  AFTER UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.on_profile_security_notify();

-- 7. Client-Callable Notification Read & Preference RPCs
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id UUID)
RETURNS public.notifications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.notifications;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  UPDATE public.notifications
  SET
    is_read = TRUE,
    read_at = COALESCE(read_at, NOW())
  WHERE id = p_notification_id
    AND user_id = auth.uid()
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notification not found.';
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  UPDATE public.notifications
  SET
    is_read = TRUE,
    read_at = COALESCE(read_at, NOW())
  WHERE user_id = auth.uid()
    AND is_read = FALSE;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_notification_preferences()
RETURNS public.notification_preferences
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefs public.notification_preferences;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (auth.uid())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_prefs
  FROM public.notification_preferences
  WHERE user_id = auth.uid();

  RETURN v_prefs;
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_notification_preferences(
  p_donations_enabled BOOLEAN,
  p_requests_enabled BOOLEAN,
  p_pickup_enabled BOOLEAN,
  p_organization_enabled BOOLEAN,
  p_wallet_enabled BOOLEAN,
  p_email_digest BOOLEAN DEFAULT FALSE
)
RETURNS public.notification_preferences
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefs public.notification_preferences;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  INSERT INTO public.notification_preferences (
    user_id, donations_enabled, requests_enabled, pickup_enabled,
    organization_enabled, wallet_enabled, security_enabled, email_digest
  )
  VALUES (
    auth.uid(),
    COALESCE(p_donations_enabled, TRUE),
    COALESCE(p_requests_enabled, TRUE),
    COALESCE(p_pickup_enabled, TRUE),
    COALESCE(p_organization_enabled, TRUE),
    COALESCE(p_wallet_enabled, TRUE),
    TRUE,
    COALESCE(p_email_digest, FALSE)
  )
  ON CONFLICT (user_id) DO UPDATE SET
    donations_enabled = EXCLUDED.donations_enabled,
    requests_enabled = EXCLUDED.requests_enabled,
    pickup_enabled = EXCLUDED.pickup_enabled,
    organization_enabled = EXCLUDED.organization_enabled,
    wallet_enabled = EXCLUDED.wallet_enabled,
    security_enabled = TRUE,
    email_digest = EXCLUDED.email_digest,
    updated_at = NOW()
  RETURNING * INTO v_prefs;

  -- Synchronize summary preferences JSONB on profiles
  UPDATE public.profiles
  SET notification_preferences = jsonb_build_object(
    'nearby_matches', v_prefs.donations_enabled,
    'request_updates', v_prefs.requests_enabled,
    'expiry_alerts', v_prefs.donations_enabled,
    'wallet_updates', v_prefs.wallet_enabled,
    'email_digest', v_prefs.email_digest
  )
  WHERE id = auth.uid();

  RETURN v_prefs;
END;
$$;

-- Helper RPC to emit expiring-soon reminders for active listings within 2 hours of deadline
CREATE OR REPLACE FUNCTION public.dispatch_expiring_soon_notifications()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_don RECORD;
  v_count INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  FOR v_don IN
    SELECT id, donor_id, title, expires_at
    FROM public.donations
    WHERE donor_id = auth.uid()
      AND status = 'active'
      AND expiring_notified = FALSE
      AND expires_at > NOW()
      AND expires_at <= NOW() + INTERVAL '2 hours'
    FOR UPDATE
  LOOP
    PERFORM public.emit_notification_internal(
      v_don.donor_id,
      'donation_expiring_soon',
      'Expiring Soon: ' || v_don.title,
      'Your active listing "' || v_don.title || '" reaches its collection deadline within 2 hours.',
      jsonb_build_object('donation_id', v_don.id),
      '/donations',
      'don-expiring-' || v_don.id::text
    );

    UPDATE public.donations
    SET expiring_notified = TRUE
    WHERE id = v_don.id;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_notification_read(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_notification_preferences() TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_notification_preferences(BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_expiring_soon_notifications() TO authenticated;

REVOKE ALL ON FUNCTION public.emit_notification_internal(UUID, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- 8. Enable Supabase Realtime publication for live notification updates
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END $$;
