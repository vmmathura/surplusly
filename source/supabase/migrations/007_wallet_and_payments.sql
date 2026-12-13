-- ============================================================================
-- SURPLUSLY — Stage 9: Non-Food Sales Wallet, Escrow Payments, Charity & Withdrawals
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Harden wallet_transactions constraints and add idempotency & audit fields
ALTER TABLE public.wallet_transactions
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS category_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS payment_provider TEXT NOT NULL DEFAULT 'sandbox',
  ADD COLUMN IF NOT EXISTS provider_event_id TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  ALTER TABLE public.wallet_transactions DROP CONSTRAINT IF EXISTS wallet_transactions_status_check;
  ALTER TABLE public.wallet_transactions
    ADD CONSTRAINT wallet_transactions_status_check
    CHECK (status IN ('pending', 'credited', 'completed', 'withdrawn', 'failed', 'refunded', 'cancelled'));
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_wallet_tx_idempotency
  ON public.wallet_transactions (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_wallet_tx_provider_event
  ON public.wallet_transactions (provider_event_id)
  WHERE provider_event_id IS NOT NULL;

-- 2. Harden payout_requests for Pending, Processing, Completed, Rejected, Failed + masking
ALTER TABLE public.payout_requests
  ADD COLUMN IF NOT EXISTS method_type TEXT NOT NULL DEFAULT 'upi',
  ADD COLUMN IF NOT EXISTS masked_destination TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS reference_number TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  ALTER TABLE public.payout_requests DROP CONSTRAINT IF EXISTS payout_requests_status_check;
  ALTER TABLE public.payout_requests
    ADD CONSTRAINT payout_requests_status_check
    CHECK (status IN ('pending', 'processing', 'completed', 'paid', 'rejected', 'failed'));
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

ALTER TABLE public.payout_requests DROP CONSTRAINT IF EXISTS payout_requests_method_type_check;
ALTER TABLE public.payout_requests
  ADD CONSTRAINT payout_requests_method_type_check
  CHECK (method_type IN ('upi', 'bank_transfer'));

CREATE UNIQUE INDEX IF NOT EXISTS uniq_payout_requests_idempotency
  ON public.payout_requests (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 3. Harden charity_donations (strictly separate from sales_wallets)
ALTER TABLE public.charity_donations
  ADD COLUMN IF NOT EXISTS cause_title TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'sandbox',
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS failure_reason TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_charity_donations_idempotency
  ON public.charity_donations (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 4. Dedicated Non-Food Escrow Payment Records Table
CREATE TABLE IF NOT EXISTS public.non_food_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.donation_requests(id) ON DELETE CASCADE,
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  payer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  provider TEXT NOT NULL DEFAULT 'sandbox' CHECK (provider IN ('sandbox', 'razorpay', 'stripe')),
  provider_order_id TEXT UNIQUE,
  provider_payment_id TEXT UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  failure_reason TEXT,
  refunded_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_non_food_payment_succeeded_req
  ON public.non_food_payments (request_id)
  WHERE status = 'succeeded';

CREATE TRIGGER trg_non_food_payments_updated_at
  BEFORE UPDATE ON public.non_food_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.non_food_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS non_food_payments_select_policy ON public.non_food_payments;
CREATE POLICY non_food_payments_select_policy ON public.non_food_payments
  FOR SELECT USING (
    payer_id = auth.uid()
    OR donor_id = auth.uid()
    OR public.is_admin()
  );

-- 5. Idempotent Webhook Events & Immutable Financial Audit Logs
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  signature_valid BOOLEAN NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS webhook_events_admin_select ON public.payment_webhook_events;
CREATE POLICY webhook_events_admin_select ON public.payment_webhook_events
  FOR SELECT USING (public.is_admin());

CREATE TABLE IF NOT EXISTS public.financial_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  amount NUMERIC(12, 2),
  currency TEXT NOT NULL DEFAULT 'INR',
  previous_status TEXT,
  new_status TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.financial_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS financial_audit_admin_select ON public.financial_audit_logs;
CREATE POLICY financial_audit_admin_select ON public.financial_audit_logs
  FOR SELECT USING (public.is_admin());

-- Enforce strict immutability on financial_audit_logs
CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Financial audit records are immutable and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_financial_audit_immutable ON public.financial_audit_logs;
CREATE TRIGGER trg_financial_audit_immutable
  BEFORE UPDATE OR DELETE ON public.financial_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

-- 6. Strict Server-Side Food Always-Free Guards (Database Constraints + Triggers)
CREATE OR REPLACE FUNCTION public.enforce_food_zero_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_category TEXT;
  v_pricing TEXT;
BEGIN
  SELECT category, pricing_type INTO v_category, v_pricing
  FROM public.donations
  WHERE id = NEW.donation_id;

  IF v_category IN ('food', 'bakery', 'packaged_food') OR v_pricing = 'free' THEN
    IF NEW.amount_paid <> 0 OR NEW.payment_status <> 'not_required' THEN
      RAISE EXCEPTION 'Food, Bakery, Packaged Food, and Free listings can never carry payment charges.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_donation_requests_food_free ON public.donation_requests;
CREATE TRIGGER trg_donation_requests_food_free
  BEFORE INSERT OR UPDATE ON public.donation_requests
  FOR EACH ROW EXECUTE FUNCTION public.enforce_food_zero_payment();

CREATE OR REPLACE FUNCTION public.enforce_no_food_wallet_tx()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_category TEXT;
  v_pricing TEXT;
BEGIN
  IF NEW.request_id IS NOT NULL THEN
    SELECT d.category, d.pricing_type INTO v_category, v_pricing
    FROM public.donation_requests dr
    JOIN public.donations d ON d.id = dr.donation_id
    WHERE dr.id = NEW.request_id;

    IF v_category IN ('food', 'bakery', 'packaged_food') THEN
      RAISE EXCEPTION 'Food, Bakery, and Packaged Food donations must always remain free and cannot generate wallet transactions.';
    END IF;

    IF NEW.type IN ('sale_escrow', 'sale_released') AND v_pricing = 'free' THEN
      RAISE EXCEPTION 'Free donations cannot generate sales wallet credits.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_tx_no_food ON public.wallet_transactions;
CREATE TRIGGER trg_wallet_tx_no_food
  BEFORE INSERT OR UPDATE ON public.wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_no_food_wallet_tx();

CREATE OR REPLACE FUNCTION public.enforce_non_food_payment_eligibility()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_category TEXT;
  v_pricing TEXT;
  v_price NUMERIC;
BEGIN
  SELECT category, pricing_type, price_amount INTO v_category, v_pricing, v_price
  FROM public.donations
  WHERE id = NEW.donation_id;

  IF v_category IN ('food', 'bakery', 'packaged_food') OR v_pricing <> 'low_price' OR COALESCE(v_price, 0) <= 0 THEN
    RAISE EXCEPTION 'Only priced non-food items support checkout payments; Food, Bakery, and Packaged Food are always free.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_non_food_payments_guard ON public.non_food_payments;
CREATE TRIGGER trg_non_food_payments_guard
  BEFORE INSERT OR UPDATE ON public.non_food_payments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_non_food_payment_eligibility();

-- 7. Update verify_collection_qr so verified QR collection atomically releases verified non-food escrow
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
  v_release_amount NUMERIC(12, 2);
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

  -- Require escrow payment completion before collection if listing is priced non-food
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
    v_req.id, v_donation.id, v_donation.donor_id, auth.uid(), v_org.id,
    v_token.id, v_req.requested_quantity, auth.uid(), NOW(), 'verified'
  )
  RETURNING * INTO v_collection;

  -- Strictly release Non-Food Escrow ONLY when parent is non-food low_price & escrow_held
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
    (v_donation.donor_id, 'collection_verified', 'collection', v_collection.id, jsonb_build_object('donation_id', v_donation.id, 'quantity', v_req.requested_quantity)),
    (auth.uid(), 'collection_verified', 'collection', v_collection.id, jsonb_build_object('donation_id', v_donation.id, 'quantity', v_req.requested_quantity));

  RETURN v_collection;
END;
$$;

-- 8. Non-Food Payment RPCs (Idempotent Server-Side Escrow Hold & Status Transitions)
CREATE OR REPLACE FUNCTION public.get_payable_non_food_requests()
RETURNS TABLE (
  request_id UUID,
  donation_id UUID,
  donation_title TEXT,
  donation_category TEXT,
  requested_quantity NUMERIC,
  quantity_unit TEXT,
  unit_price NUMERIC,
  total_amount NUMERIC,
  request_status TEXT,
  payment_status TEXT,
  donor_name TEXT,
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
    dr.id AS request_id,
    d.id AS donation_id,
    d.title AS donation_title,
    d.category AS donation_category,
    dr.requested_quantity,
    d.quantity_unit,
    d.price_amount AS unit_price,
    ROUND((dr.requested_quantity * d.price_amount)::numeric, 2) AS total_amount,
    dr.status AS request_status,
    dr.payment_status,
    p.full_name AS donor_name,
    dr.created_at
  FROM public.donation_requests dr
  JOIN public.donations d ON d.id = dr.donation_id
  JOIN public.profiles p ON p.id = d.donor_id
  WHERE dr.requester_id = auth.uid()
    AND d.category NOT IN ('food', 'bakery', 'packaged_food')
    AND d.pricing_type = 'low_price'
    AND d.price_amount > 0
    AND dr.status IN ('accepted', 'ready_for_pickup', 'pending')
  ORDER BY dr.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.initiate_non_food_payment(
  p_request_id UUID,
  p_idempotency_key TEXT,
  p_provider TEXT DEFAULT 'sandbox',
  p_simulate_outcome TEXT DEFAULT 'succeeded'
)
RETURNS public.non_food_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.donation_requests;
  v_donation public.donations;
  v_existing public.non_food_payments;
  v_payment public.non_food_payments;
  v_amount NUMERIC(12, 2);
  v_clean_key TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  v_clean_key := TRIM(COALESCE(p_idempotency_key, ''));
  IF v_clean_key = '' THEN
    RAISE EXCEPTION 'Idempotency key is required.';
  END IF;

  -- Check existing idempotent attempt first
  SELECT * INTO v_existing
  FROM public.non_food_payments
  WHERE idempotency_key = v_clean_key;

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_req
  FROM public.donation_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation request not found.';
  END IF;

  IF v_req.requester_id <> auth.uid() THEN
    RAISE EXCEPTION 'Forbidden: Only the requesting receiver can pay for this request.';
  END IF;

  IF v_req.payment_status IN ('escrow_held', 'released') THEN
    RAISE EXCEPTION 'Duplicate payment blocked: this request has already been paid.';
  END IF;

  IF v_req.status IN ('rejected', 'cancelled', 'expired', 'collected') THEN
    RAISE EXCEPTION 'Payment is not allowed when request status is %.', v_req.status;
  END IF;

  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = v_req.donation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation listing not found.';
  END IF;

  IF v_donation.category IN ('food', 'bakery', 'packaged_food') OR v_donation.pricing_type <> 'low_price' OR v_donation.price_amount <= 0 THEN
    RAISE EXCEPTION 'Food, Bakery, Packaged Food, and Free items are strictly free and require no payment.';
  END IF;

  v_amount := ROUND((v_req.requested_quantity * v_donation.price_amount)::numeric, 2);

  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Calculated payment amount must be positive.';
  END IF;

  -- When external provider is configured, callers use Edge Function and webhook settles status.
  -- In explicit sandbox mode (when provider credentials are not configured), resolve immediately server-side.
  INSERT INTO public.non_food_payments (
    request_id, donation_id, payer_id, donor_id, amount, currency,
    provider, provider_order_id, provider_payment_id, idempotency_key,
    signature_verified, status, failure_reason, metadata
  )
  VALUES (
    v_req.id,
    v_donation.id,
    auth.uid(),
    v_donation.donor_id,
    v_amount,
    v_donation.currency,
    CASE WHEN p_provider IN ('sandbox', 'razorpay', 'stripe') THEN p_provider ELSE 'sandbox' END,
    'ORD-' || UPPER(LEFT(gen_random_uuid()::text, 10)),
    CASE WHEN p_provider = 'sandbox' AND p_simulate_outcome = 'succeeded'
      THEN 'SBX-PAY-' || UPPER(LEFT(gen_random_uuid()::text, 10))
      ELSE NULL
    END,
    v_clean_key,
    (p_provider = 'sandbox' AND p_simulate_outcome = 'succeeded'),
    CASE
      WHEN p_provider <> 'sandbox' THEN 'pending'
      WHEN p_simulate_outcome = 'failed' THEN 'failed'
      WHEN p_simulate_outcome = 'pending' THEN 'pending'
      ELSE 'succeeded'
    END,
    CASE WHEN p_provider = 'sandbox' AND p_simulate_outcome = 'failed'
      THEN 'Sandbox simulated card/UPI decline.'
      ELSE NULL
    END,
    jsonb_build_object('mode', p_provider, 'quantity', v_req.requested_quantity)
  )
  RETURNING * INTO v_payment;

  IF v_payment.status = 'succeeded' THEN
    UPDATE public.donation_requests
    SET payment_status = 'escrow_held', amount_paid = v_amount
    WHERE id = v_req.id;

    INSERT INTO public.sales_wallets (user_id)
    VALUES (v_donation.donor_id)
    ON CONFLICT (user_id) DO NOTHING;

    UPDATE public.sales_wallets
    SET pending_escrow = pending_escrow + v_amount
    WHERE user_id = v_donation.donor_id;

    INSERT INTO public.wallet_transactions (
      wallet_user_id, request_id, type, amount, status,
      reference_code, notes, idempotency_key, category_snapshot, payment_provider
    )
    VALUES (
      v_donation.donor_id,
      v_req.id,
      'sale_escrow',
      v_amount,
      'pending',
      v_payment.provider_payment_id,
      'Escrow held (releases after QR pickup verification): ' || v_donation.title,
      'escrow-' || v_req.id::text,
      v_donation.category,
      v_payment.provider
    )
    ON CONFLICT (idempotency_key) DO NOTHING;

    INSERT INTO public.financial_audit_logs (
      actor_id, action, entity_type, entity_id, amount, previous_status, new_status, details
    )
    VALUES (
      auth.uid(),
      'non_food_escrow_held',
      'non_food_payment',
      v_payment.id,
      v_amount,
      v_req.payment_status,
      'escrow_held',
      jsonb_build_object('provider', v_payment.provider, 'request_id', v_req.id)
    );
  ELSE
    UPDATE public.donation_requests
    SET payment_status = CASE WHEN v_payment.status = 'failed' THEN 'failed' ELSE 'pending' END
    WHERE id = v_req.id;

    INSERT INTO public.financial_audit_logs (
      actor_id, action, entity_type, entity_id, amount, previous_status, new_status, details
    )
    VALUES (
      auth.uid(),
      'non_food_payment_' || v_payment.status,
      'non_food_payment',
      v_payment.id,
      v_amount,
      v_req.payment_status,
      v_payment.status,
      jsonb_build_object('provider', v_payment.provider, 'reason', v_payment.failure_reason)
    );
  END IF;

  RETURN v_payment;
END;
$$;

-- 9. Charity Contributions RPCs (Strictly Separate Ledger; Approved Orgs Only)
CREATE OR REPLACE FUNCTION public.get_verified_charity_causes()
RETURNS TABLE (
  organization_id UUID,
  name TEXT,
  org_type TEXT,
  city TEXT,
  state TEXT,
  about TEXT,
  verified_at TIMESTAMPTZ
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
    o.id AS organization_id,
    o.name,
    o.org_type,
    o.city,
    o.state,
    o.about,
    o.verified_at
  FROM public.organizations o
  WHERE o.verification_status = 'approved'
  ORDER BY o.verified_at DESC NULLS LAST, o.name ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_charity_contribution(
  p_organization_id UUID,
  p_amount NUMERIC,
  p_message TEXT DEFAULT '',
  p_idempotency_key TEXT DEFAULT '',
  p_provider TEXT DEFAULT 'sandbox',
  p_simulate_outcome TEXT DEFAULT 'succeeded'
)
RETURNS public.charity_donations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org public.organizations;
  v_existing public.charity_donations;
  v_charity public.charity_donations;
  v_clean_key TEXT;
  v_status TEXT;
  v_receipt TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Contribution amount must be greater than zero.';
  END IF;

  v_clean_key := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
  IF v_clean_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.charity_donations
    WHERE idempotency_key = v_clean_key;
    IF FOUND THEN
      RETURN v_existing;
    END IF;
  END IF;

  SELECT * INTO v_org
  FROM public.organizations
  WHERE id = p_organization_id;

  IF NOT FOUND OR v_org.verification_status <> 'approved' THEN
    RAISE EXCEPTION 'Charity contributions can only target Admin-verified organizations.';
  END IF;

  v_status := CASE
    WHEN p_provider <> 'sandbox' THEN 'pending'
    WHEN p_simulate_outcome = 'failed' THEN 'failed'
    WHEN p_simulate_outcome = 'pending' THEN 'pending'
    ELSE 'succeeded'
  END;

  -- Generate official receipt ONLY when verified payment succeeds
  v_receipt := CASE
    WHEN v_status = 'succeeded'
      THEN 'SLY-CHR-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || UPPER(LEFT(gen_random_uuid()::text, 6))
    ELSE NULL
  END;

  INSERT INTO public.charity_donations (
    donor_id, organization_id, cause_title, amount, currency,
    payment_provider_ref, provider, idempotency_key, status,
    message, receipt_number, verified_at, failure_reason
  )
  VALUES (
    auth.uid(),
    v_org.id,
    v_org.name,
    ROUND(p_amount::numeric, 2),
    'INR',
    CASE WHEN v_status <> 'pending' OR p_provider <> 'sandbox'
      THEN 'CHR-' || UPPER(LEFT(gen_random_uuid()::text, 10))
      ELSE NULL
    END,
    CASE WHEN p_provider IN ('sandbox', 'razorpay', 'stripe') THEN p_provider ELSE 'sandbox' END,
    v_clean_key,
    v_status,
    COALESCE(TRIM(p_message), ''),
    v_receipt,
    CASE WHEN v_status = 'succeeded' THEN NOW() ELSE NULL END,
    CASE WHEN v_status = 'failed' THEN 'Sandbox simulated payment decline.' ELSE NULL END
  )
  RETURNING * INTO v_charity;

  INSERT INTO public.financial_audit_logs (
    actor_id, action, entity_type, entity_id, amount, previous_status, new_status, details
  )
  VALUES (
    auth.uid(),
    'charity_contribution_' || v_status,
    'charity_donation',
    v_charity.id,
    v_charity.amount,
    NULL,
    v_status,
    jsonb_build_object('organization_id', v_org.id, 'receipt_number', v_charity.receipt_number)
  );

  IF v_status = 'succeeded' THEN
    INSERT INTO public.notifications (user_id, type, title, body, data)
    VALUES (
      v_org.owner_id,
      'wallet_credited',
      'New Charity Contribution Received',
      'A supporter contributed ₹' || v_charity.amount::text || ' to ' || v_org.name || '.',
      jsonb_build_object('charity_donation_id', v_charity.id, 'amount', v_charity.amount)
    );
  END IF;

  RETURN v_charity;
END;
$$;

-- 10. Withdrawal Request RPC (Atomic Available-Balance Reservation & Masking)
CREATE OR REPLACE FUNCTION public.request_wallet_withdrawal(
  p_amount NUMERIC,
  p_method_type TEXT,
  p_upi_id TEXT DEFAULT NULL,
  p_account_holder TEXT DEFAULT NULL,
  p_account_number TEXT DEFAULT NULL,
  p_ifsc_code TEXT DEFAULT NULL,
  p_bank_name TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT ''
)
RETURNS public.payout_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
  v_wallet public.sales_wallets;
  v_existing public.payout_requests;
  v_payout public.payout_requests;
  v_clean_key TEXT;
  v_masked TEXT;
  v_method_json JSONB;
  v_clean_amount NUMERIC(12, 2);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account is not eligible to request withdrawals.';
  END IF;

  v_clean_amount := ROUND(COALESCE(p_amount, 0)::numeric, 2);
  IF v_clean_amount < 100 THEN
    RAISE EXCEPTION 'Minimum withdrawal amount is ₹100.';
  END IF;

  v_clean_key := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
  IF v_clean_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.payout_requests
    WHERE idempotency_key = v_clean_key;
    IF FOUND THEN
      RETURN v_existing;
    END IF;
  END IF;

  IF p_method_type NOT IN ('upi', 'bank_transfer') THEN
    RAISE EXCEPTION 'Unsupported payout method: %.', p_method_type;
  END IF;

  IF p_method_type = 'upi' THEN
    IF COALESCE(TRIM(p_upi_id), '') !~ '^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$' THEN
      RAISE EXCEPTION 'Enter a valid UPI ID (e.g. name@bank).';
    END IF;
    v_masked := LEFT(TRIM(p_upi_id), 2) || '***@' || SPLIT_PART(TRIM(p_upi_id), '@', 2);
    v_method_json := jsonb_build_object(
      'type', 'upi',
      'masked', v_masked,
      'upi_handle_suffix', SPLIT_PART(TRIM(p_upi_id), '@', 2)
    );
  ELSE
    IF COALESCE(TRIM(p_account_holder), '') = '' OR LENGTH(REGEXP_REPLACE(COALESCE(p_account_number, ''), '\D', '', 'g')) < 8 THEN
      RAISE EXCEPTION 'Valid account holder name and account number are required.';
    END IF;
    IF UPPER(TRIM(COALESCE(p_ifsc_code, ''))) !~ '^[A-Z]{4}0[A-Z0-9]{6}$' THEN
      RAISE EXCEPTION 'Enter a valid 11-character IFSC code.';
    END IF;
    IF COALESCE(TRIM(p_bank_name), '') = '' THEN
      RAISE EXCEPTION 'Bank name is required.';
    END IF;
    v_masked := 'XXXX' || RIGHT(REGEXP_REPLACE(p_account_number, '\D', '', 'g'), 4) || ' · ' || TRIM(p_bank_name);
    v_method_json := jsonb_build_object(
      'type', 'bank_transfer',
      'masked', v_masked,
      'account_holder', TRIM(p_account_holder),
      'ifsc_code', UPPER(TRIM(p_ifsc_code)),
      'bank_name', TRIM(p_bank_name)
    );
  END IF;

  INSERT INTO public.sales_wallets (user_id)
  VALUES (auth.uid())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_wallet
  FROM public.sales_wallets
  WHERE user_id = auth.uid()
  FOR UPDATE;

  IF v_wallet.available_balance < v_clean_amount THEN
    RAISE EXCEPTION 'Insufficient available wallet balance (₹% available).', v_wallet.available_balance;
  END IF;

  -- Atomically reserve balance so concurrent withdrawals cannot overdraw
  UPDATE public.sales_wallets
  SET
    available_balance = available_balance - v_clean_amount,
    payout_details = v_method_json
  WHERE user_id = auth.uid();

  INSERT INTO public.payout_requests (
    user_id, amount, method_type, masked_destination,
    payout_method, status, idempotency_key
  )
  VALUES (
    auth.uid(), v_clean_amount, p_method_type, v_masked,
    v_method_json, 'pending', v_clean_key
  )
  RETURNING * INTO v_payout;

  INSERT INTO public.wallet_transactions (
    wallet_user_id, type, amount, status, reference_code,
    notes, idempotency_key
  )
  VALUES (
    auth.uid(),
    'withdrawal_requested',
    v_clean_amount,
    'pending',
    'WDR-' || UPPER(LEFT(v_payout.id::text, 8)),
    'Withdrawal requested to ' || v_masked,
    COALESCE(v_clean_key, 'wdr-' || v_payout.id::text)
  );

  INSERT INTO public.financial_audit_logs (
    actor_id, action, entity_type, entity_id, amount, previous_status, new_status, details
  )
  VALUES (
    auth.uid(),
    'withdrawal_requested',
    'payout_request',
    v_payout.id,
    v_clean_amount,
    NULL,
    'pending',
    jsonb_build_object('method_type', p_method_type, 'masked_destination', v_masked)
  );

  RETURN v_payout;
END;
$$;

-- 11. Admin Financial RPCs (Payout Decisions, Refunds, Audit Overview)
CREATE OR REPLACE FUNCTION public.admin_process_withdrawal(
  p_payout_id UUID,
  p_decision TEXT,
  p_reference_number TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.payout_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payout public.payout_requests;
  v_prev_status TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  IF p_decision NOT IN ('processing', 'completed', 'rejected', 'failed') THEN
    RAISE EXCEPTION 'Invalid withdrawal decision: %.', p_decision;
  END IF;

  SELECT * INTO v_payout
  FROM public.payout_requests
  WHERE id = p_payout_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Withdrawal request not found.';
  END IF;

  v_prev_status := v_payout.status;
  IF v_prev_status NOT IN ('pending', 'processing') THEN
    RAISE EXCEPTION 'Withdrawal request is already finalized (%).', v_prev_status;
  END IF;

  IF p_decision = 'completed' AND COALESCE(TRIM(p_reference_number), '') = '' THEN
    RAISE EXCEPTION 'Transfer reference / UTR number is required before marking withdrawal completed.';
  END IF;

  IF p_decision IN ('rejected', 'failed') AND COALESCE(TRIM(p_reason), '') = '' THEN
    RAISE EXCEPTION 'A clear reason is required when marking a withdrawal rejected or failed.';
  END IF;

  UPDATE public.sales_wallets
  SET
    available_balance = CASE
      WHEN p_decision IN ('rejected', 'failed') THEN available_balance + v_payout.amount
      ELSE available_balance
    END,
    total_withdrawn = CASE
      WHEN p_decision = 'completed' THEN total_withdrawn + v_payout.amount
      ELSE total_withdrawn
    END
  WHERE user_id = v_payout.user_id;

  UPDATE public.payout_requests
  SET
    status = p_decision,
    reference_number = NULLIF(TRIM(COALESCE(p_reference_number, '')), ''),
    rejection_reason = NULLIF(TRIM(COALESCE(p_reason, '')), ''),
    admin_notes = NULLIF(TRIM(COALESCE(p_reason, '')), ''),
    processed_by = auth.uid(),
    processed_at = CASE WHEN p_decision = 'processing' THEN NULL ELSE NOW() END
  WHERE id = p_payout_id
  RETURNING * INTO v_payout;

  IF p_decision = 'completed' THEN
    INSERT INTO public.wallet_transactions (
      wallet_user_id, type, amount, status, reference_code, notes, idempotency_key
    )
    VALUES (
      v_payout.user_id, 'withdrawal_paid', v_payout.amount, 'withdrawn',
      v_payout.reference_number,
      'Withdrawal settled to ' || v_payout.masked_destination,
      'wdr-paid-' || v_payout.id::text
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  ELSIF p_decision IN ('rejected', 'failed') THEN
    INSERT INTO public.wallet_transactions (
      wallet_user_id, type, amount, status, reference_code, notes, idempotency_key
    )
    VALUES (
      v_payout.user_id, 'refund', v_payout.amount, p_decision,
      'WDR-REV-' || UPPER(LEFT(v_payout.id::text, 6)),
      'Withdrawal ' || p_decision || ': ' || COALESCE(v_payout.rejection_reason, 'Returned to wallet'),
      'wdr-rev-' || v_payout.id::text
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;

  INSERT INTO public.financial_audit_logs (
    actor_id, action, entity_type, entity_id, amount, previous_status, new_status, details
  )
  VALUES (
    auth.uid(),
    'admin_withdrawal_' || p_decision,
    'payout_request',
    v_payout.id,
    v_payout.amount,
    v_prev_status,
    p_decision,
    jsonb_build_object('reference_number', v_payout.reference_number, 'reason', v_payout.rejection_reason)
  );

  INSERT INTO public.notifications (user_id, type, title, body, data)
  VALUES (
    v_payout.user_id,
    'payout_updated',
    'Withdrawal Status: ' || INITCAP(p_decision),
    CASE
      WHEN p_decision = 'completed' THEN 'Your withdrawal of ₹' || v_payout.amount::text || ' was settled (Ref: ' || v_payout.reference_number || ').'
      WHEN p_decision = 'processing' THEN 'Your withdrawal of ₹' || v_payout.amount::text || ' is now processing.'
      ELSE 'Your withdrawal of ₹' || v_payout.amount::text || ' was ' || p_decision || ' and returned to your available balance.'
    END,
    jsonb_build_object('payout_id', v_payout.id, 'status', p_decision)
  );

  RETURN v_payout;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_refund_non_food_payment(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS public.non_food_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.non_food_payments;
  v_req public.donation_requests;
  v_wallet public.sales_wallets;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required.';
  END IF;

  IF COALESCE(TRIM(p_reason), '') = '' THEN
    RAISE EXCEPTION 'Refund reason is required.';
  END IF;

  SELECT * INTO v_payment
  FROM public.non_food_payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found.';
  END IF;

  IF v_payment.status <> 'succeeded' THEN
    RAISE EXCEPTION 'Only succeeded payments can be refunded (current status: %).', v_payment.status;
  END IF;

  SELECT * INTO v_req
  FROM public.donation_requests
  WHERE id = v_payment.request_id
  FOR UPDATE;

  SELECT * INTO v_wallet
  FROM public.sales_wallets
  WHERE user_id = v_payment.donor_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_req.payment_status = 'escrow_held' THEN
      UPDATE public.sales_wallets
      SET pending_escrow = GREATEST(0, pending_escrow - v_payment.amount)
      WHERE user_id = v_payment.donor_id;
    ELSIF v_req.payment_status = 'released' THEN
      IF v_wallet.available_balance < v_payment.amount THEN
        RAISE EXCEPTION 'Donor wallet balance is below refund amount; manual recovery required before reversing released escrow.';
      END IF;
      UPDATE public.sales_wallets
      SET available_balance = available_balance - v_payment.amount
      WHERE user_id = v_payment.donor_id;
    END IF;
  END IF;

  UPDATE public.non_food_payments
  SET status = 'refunded', refunded_at = NOW(), failure_reason = TRIM(p_reason)
  WHERE id = v_payment.id
  RETURNING * INTO v_payment;

  UPDATE public.donation_requests
  SET payment_status = 'refunded'
  WHERE id = v_payment.request_id;

  INSERT INTO public.wallet_transactions (
    wallet_user_id, request_id, type, amount, status, reference_code, notes, idempotency_key
  )
  VALUES (
    v_payment.donor_id, v_payment.request_id, 'refund', v_payment.amount, 'refunded',
    'REF-' || UPPER(LEFT(v_payment.id::text, 8)),
    'Admin payment refund: ' || TRIM(p_reason),
    'pay-ref-' || v_payment.id::text
  )
  ON CONFLICT (idempotency_key) DO NOTHING;

  INSERT INTO public.financial_audit_logs (
    actor_id, action, entity_type, entity_id, amount, previous_status, new_status, details
  )
  VALUES (
    auth.uid(), 'admin_non_food_refund', 'non_food_payment', v_payment.id,
    v_payment.amount, 'succeeded', 'refunded',
    jsonb_build_object('reason', TRIM(p_reason), 'request_id', v_payment.request_id)
  );

  RETURN v_payment;
END;
$$;

-- Webhook settlement RPC called via service role Edge Function
CREATE OR REPLACE FUNCTION public.settle_payment_webhook(
  p_provider TEXT,
  p_event_id TEXT,
  p_event_type TEXT,
  p_signature_valid BOOLEAN,
  p_entity_kind TEXT,
  p_provider_order_id TEXT,
  p_provider_payment_id TEXT,
  p_outcome TEXT,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_exists BOOLEAN;
  v_nfp public.non_food_payments;
  v_chr public.charity_donations;
BEGIN
  IF NOT p_signature_valid THEN
    INSERT INTO public.payment_webhook_events (provider, event_id, event_type, signature_valid, payload)
    VALUES (p_provider, p_event_id || '-invalid', p_event_type, FALSE, p_payload)
    ON CONFLICT (event_id) DO NOTHING;
    RAISE EXCEPTION 'Invalid payment webhook signature.';
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.payment_webhook_events WHERE event_id = p_event_id)
  INTO v_event_exists;

  IF v_event_exists THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.payment_webhook_events (provider, event_id, event_type, signature_valid, payload, processed_at)
  VALUES (p_provider, p_event_id, p_event_type, TRUE, p_payload, NOW());

  IF p_entity_kind = 'non_food' THEN
    SELECT * INTO v_nfp
    FROM public.non_food_payments
    WHERE provider_order_id = p_provider_order_id
    FOR UPDATE;

    IF FOUND AND v_nfp.status = 'pending' THEN
      IF p_outcome = 'succeeded' THEN
        UPDATE public.non_food_payments
        SET status = 'succeeded', provider_payment_id = p_provider_payment_id, signature_verified = TRUE
        WHERE id = v_nfp.id;

        UPDATE public.donation_requests
        SET payment_status = 'escrow_held', amount_paid = v_nfp.amount
        WHERE id = v_nfp.request_id;

        INSERT INTO public.sales_wallets (user_id) VALUES (v_nfp.donor_id) ON CONFLICT (user_id) DO NOTHING;
        UPDATE public.sales_wallets SET pending_escrow = pending_escrow + v_nfp.amount WHERE user_id = v_nfp.donor_id;

        INSERT INTO public.wallet_transactions (
          wallet_user_id, request_id, type, amount, status, reference_code, notes, idempotency_key, payment_provider
        )
        VALUES (
          v_nfp.donor_id, v_nfp.request_id, 'sale_escrow', v_nfp.amount, 'pending',
          p_provider_payment_id, 'Escrow held via verified webhook',
          'escrow-' || v_nfp.request_id::text, p_provider
        ) ON CONFLICT (idempotency_key) DO NOTHING;
      ELSIF p_outcome = 'failed' THEN
        UPDATE public.non_food_payments SET status = 'failed', signature_verified = TRUE WHERE id = v_nfp.id;
        UPDATE public.donation_requests SET payment_status = 'failed' WHERE id = v_nfp.request_id;
      END IF;
    END IF;
  ELSIF p_entity_kind = 'charity' THEN
    SELECT * INTO v_chr
    FROM public.charity_donations
    WHERE payment_provider_ref = p_provider_order_id
    FOR UPDATE;

    IF FOUND AND v_chr.status = 'pending' THEN
      IF p_outcome = 'succeeded' THEN
        UPDATE public.charity_donations
        SET
          status = 'succeeded',
          verified_at = NOW(),
          receipt_number = 'SLY-CHR-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || UPPER(LEFT(gen_random_uuid()::text, 6))
        WHERE id = v_chr.id;
      ELSIF p_outcome = 'failed' THEN
        UPDATE public.charity_donations SET status = 'failed' WHERE id = v_chr.id;
      END IF;
    END IF;
  END IF;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_payable_non_food_requests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.initiate_non_food_payment(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_verified_charity_causes() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_charity_contribution(UUID, NUMERIC, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_wallet_withdrawal(NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_process_withdrawal(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_refund_non_food_payment(UUID, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.settle_payment_webhook(TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_payment_webhook(TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, JSONB) TO service_role;
