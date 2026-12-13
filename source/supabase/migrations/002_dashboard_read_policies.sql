-- ============================================================================
-- SURPLUSLY — Stage 4: Safe Read RLS Policies for Donor & Receiver Dashboards
-- ============================================================================

-- Donors can read their own donations; Admins can read all donations.
-- (Public/15 km receiver discovery with PII masking will be added via RPC in the Discovery stage.)
CREATE POLICY donations_select_own_or_admin ON public.donations
  FOR SELECT USING (
    donor_id = auth.uid()
    OR public.is_admin()
  );

-- Requesters can read their own requests; Donors can read requests on their own donations; Admins all.
CREATE POLICY donation_requests_select_participant_or_admin ON public.donation_requests
  FOR SELECT USING (
    requester_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.donations d
      WHERE d.id = donation_id AND d.donor_id = auth.uid()
    )
  );
