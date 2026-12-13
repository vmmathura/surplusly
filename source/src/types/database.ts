export type UserRole = 'donor' | 'receiver' | 'admin';

export type PublicSignupRole = 'donor' | 'receiver';

export type AccountSignupType =
  | 'donor'
  | 'individual_receiver'
  | 'organization_receiver'
  | 'both';

export type ReceiverType = 'individual' | 'organization';

export type ActiveDashboardRole = 'donor' | 'receiver';

export type OrgVerificationStatus =
  | 'draft'
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected';

export type OrgDocType =
  | 'gov_registration'
  | 'authorization_proof'
  | 'fssai_certificate'
  | 'other';

export type DonationCategory =
  | 'food'
  | 'bakery'
  | 'packaged_food'
  | 'electronics'
  | 'clothes'
  | 'books'
  | 'stationery'
  | 'household'
  | 'other';

export type DonationStatus =
  | 'draft'
  | 'pending_review'
  | 'active'
  | 'reserved'
  | 'completed'
  | 'expired'
  | 'cancelled'
  | 'removed';

export type RequestStatus =
  | 'pending'
  | 'accepted'
  | 'ready_for_pickup'
  | 'rejected'
  | 'cancelled'
  | 'collected'
  | 'expired';

export type NotificationPreferences = {
  nearby_matches: boolean;
  request_updates: boolean;
  expiry_alerts: boolean;
  wallet_updates: boolean;
  email_digest: boolean;
};

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  phone_verified: boolean;
  role: UserRole;
  can_donate?: boolean;
  can_receive?: boolean;
  receiver_type?: ReceiverType;
  active_role?: ActiveDashboardRole;
  avatar_url: string | null;
  bio: string | null;
  default_city: string | null;
  default_lat: number | null;
  default_lng: number | null;
  discovery_radius_km: number;
  notification_preferences: NotificationPreferences;
  trust_score: number;
  is_suspended: boolean;
  created_at: string;
  updated_at: string;
};

export type OrganizationSummary = {
  id: string;
  owner_id: string;
  name: string;
  org_type: string;
  registration_number: string;
  verification_status: OrgVerificationStatus;
  rejection_reason: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  verified_at: string | null;
  updated_at: string;
};

export type ProfileUpdateInput = Partial<
  Pick<
    Profile,
    | 'full_name'
    | 'phone'
    | 'avatar_url'
    | 'bio'
    | 'default_city'
    | 'default_lat'
    | 'default_lng'
    | 'discovery_radius_km'
    | 'notification_preferences'
  >
>;

export type OrganizationRow = OrganizationSummary & {
  year_established: number | null;
  about: string | null;
  authorized_person: string;
  official_email: string;
  phone: string;
  address: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  logo_url: string | null;
  verified_by: string | null;
  created_at: string;
};

export type OrganizationDocumentRow = {
  id: string;
  organization_id: string;
  doc_type: OrgDocType;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
};

export type DonationMediaRow = {
  id: string;
  donation_id: string;
  media_type: 'image' | 'video';
  storage_path: string;
  sort_order: number;
  size_bytes: number;
  created_at: string;
};

export type DonationRow = {
  id: string;
  donor_id: string;
  category: DonationCategory;
  title: string;
  description: string;
  quantity_total: number;
  quantity_remaining: number;
  quantity_unit: string;
  pricing_type: 'free' | 'low_price';
  price_amount: number;
  currency: string;
  category_details: Record<string, unknown>;
  pickup_address: string;
  pickup_city: string;
  pickup_pincode: string;
  pickup_lat: number;
  pickup_lng: number;
  contact_name: string;
  contact_phone: string;
  pickup_timings: string;
  collection_instructions: string | null;
  status: DonationStatus;
  is_duplicate_flagged: boolean;
  expires_at: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type NearbyDonationItem = {
  id: string;
  donor_id: string;
  category: DonationCategory;
  title: string;
  description: string;
  quantity_total: number;
  quantity_remaining: number;
  quantity_unit: string;
  pricing_type: 'free' | 'low_price';
  price_amount: number;
  currency: string;
  category_details: Record<string, unknown>;
  pickup_city: string;
  pickup_pincode: string;
  pickup_timings: string;
  status: DonationStatus;
  expires_at: string;
  published_at: string | null;
  distance_km: number | null;
  cover_image_path: string | null;
};

export type DonationRequestRow = {
  id: string;
  donation_id: string;
  requester_id: string;
  organization_id: string | null;
  requested_quantity: number;
  beneficiary_count?: number | null;
  purpose?: string;
  preferred_pickup_time: string;
  note: string | null;
  status: RequestStatus;
  rejection_reason?: string | null;
  payment_status: string;
  amount_paid: number;
  accepted_at?: string | null;
  responded_at?: string | null;
  collected_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type DonationDetailSafe = {
  id: string;
  donor_id: string;
  donor_name: string;
  donor_trust_score: number;
  category: DonationCategory;
  title: string;
  description: string;
  quantity_total: number;
  quantity_remaining: number;
  quantity_unit: string;
  pricing_type: 'free' | 'low_price';
  price_amount: number;
  currency: string;
  category_details: Record<string, unknown>;
  pickup_city: string;
  pickup_pincode: string;
  pickup_timings: string;
  collection_instructions: string | null;
  pickup_address: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  status: DonationStatus;
  expires_at: string;
  published_at: string | null;
  media_items: Array<{
    id: string;
    media_type: 'image' | 'video';
    storage_path: string;
    sort_order: number;
  }>;
  my_request_id: string | null;
  my_request_status: RequestStatus | null;
};

export type DonorIncomingRequestItem = {
  id: string;
  donation_id: string;
  donation_title: string;
  donation_category: DonationCategory;
  quantity_unit: string;
  donation_quantity_remaining: number;
  donation_status: DonationStatus;
  requester_id: string;
  organization_id: string | null;
  organization_name: string;
  organization_type: string;
  organization_verification_status: OrgVerificationStatus;
  requested_quantity: number;
  beneficiary_count: number | null;
  purpose: string;
  preferred_pickup_time: string;
  note: string | null;
  status: RequestStatus;
  rejection_reason: string | null;
  accepted_at: string | null;
  ready_for_pickup_at?: string | null;
  responded_at: string | null;
  collected_at: string | null;
  payment_status?: string;
  amount_paid?: number;
  created_at: string;
};

export type ReceiverMyRequestItem = {
  id: string;
  donation_id: string;
  donation_title: string;
  donation_category: DonationCategory;
  quantity_unit: string;
  pickup_city: string;
  pickup_timings: string;
  expires_at: string;
  pickup_address: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  collection_instructions: string | null;
  requested_quantity: number;
  beneficiary_count: number | null;
  purpose: string;
  preferred_pickup_time: string;
  note: string | null;
  status: RequestStatus;
  rejection_reason: string | null;
  accepted_at: string | null;
  ready_for_pickup_at?: string | null;
  responded_at: string | null;
  collected_at: string | null;
  payment_status?: string;
  amount_paid?: number;
  created_at: string;
};

export type PickupQrPass = {
  request_id: string;
  qr_token: string;
  backup_code: string;
  expires_at: string;
  ready_for_pickup_at: string;
};

export type CollectionRow = {
  id: string;
  request_id: string;
  donation_id: string;
  donor_id: string;
  receiver_id: string;
  organization_id: string | null;
  qr_token_id: string;
  collected_quantity: number;
  verified_by: string;
  verified_at: string;
  status: 'verified';
  created_at: string;
};

export type CollectionHistoryItem = {
  id: string;
  request_id: string;
  donation_id: string;
  donation_title: string;
  donation_category: DonationCategory;
  quantity_unit: string;
  pickup_city: string;
  donor_id: string;
  donor_name: string;
  receiver_id: string;
  organization_id: string | null;
  organization_name: string;
  collected_quantity: number;
  verified_at: string;
  status: 'verified';
};

export type SalesWalletRow = {
  user_id: string;
  available_balance: number;
  pending_escrow: number;
  total_earned: number;
  total_withdrawn: number;
  payout_details?: Record<string, unknown>;
  updated_at: string;
};

export type WalletTxType =
  | 'sale_escrow'
  | 'sale_released'
  | 'withdrawal_requested'
  | 'withdrawal_paid'
  | 'refund';

export type WalletTxStatus =
  | 'pending'
  | 'credited'
  | 'completed'
  | 'withdrawn'
  | 'failed'
  | 'refunded'
  | 'cancelled';

export type WalletTransactionRow = {
  id: string;
  wallet_user_id: string;
  request_id: string | null;
  type: WalletTxType;
  amount: number;
  status: WalletTxStatus;
  reference_code: string | null;
  notes: string | null;
  idempotency_key: string | null;
  category_snapshot: string | null;
  payment_provider: string;
  created_at: string;
};

export type PayoutStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'paid'
  | 'rejected'
  | 'failed';

export type PayoutRequestRow = {
  id: string;
  user_id: string;
  amount: number;
  method_type: 'upi' | 'bank_transfer';
  masked_destination: string;
  payout_method: Record<string, unknown>;
  status: PayoutStatus;
  rejection_reason: string | null;
  reference_number: string | null;
  admin_notes: string | null;
  processed_by: string | null;
  processed_at: string | null;
  created_at: string;
};

export type NonFoodPaymentRow = {
  id: string;
  request_id: string;
  donation_id: string;
  payer_id: string;
  donor_id: string;
  amount: number;
  currency: string;
  provider: 'sandbox' | 'razorpay' | 'stripe';
  provider_order_id: string | null;
  provider_payment_id: string | null;
  idempotency_key: string;
  signature_verified: boolean;
  status: 'pending' | 'succeeded' | 'failed' | 'refunded';
  failure_reason: string | null;
  refunded_at: string | null;
  created_at: string;
};

export type PayableNonFoodRequestItem = {
  request_id: string;
  donation_id: string;
  donation_title: string;
  donation_category: DonationCategory;
  requested_quantity: number;
  quantity_unit: string;
  unit_price: number;
  total_amount: number;
  request_status: RequestStatus;
  payment_status: string;
  donor_name: string;
  created_at: string;
};

export type VerifiedCharityCause = {
  organization_id: string;
  name: string;
  org_type: string;
  city: string;
  state: string;
  about: string;
  verified_at: string | null;
};

export type CharityDonationRow = {
  id: string;
  donor_id: string;
  organization_id: string;
  cause_title?: string;
  amount: number;
  currency: string;
  payment_provider_ref?: string | null;
  provider?: string;
  status: 'pending' | 'succeeded' | 'failed' | 'refunded';
  message?: string;
  receipt_number?: string | null;
  verified_at?: string | null;
  failure_reason?: string | null;
  created_at: string;
};

export type FinancialAuditLogRow = {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  amount: number | null;
  currency: string;
  previous_status: string | null;
  new_status: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type NotificationCategory =
  | 'donations'
  | 'requests'
  | 'pickup'
  | 'organization'
  | 'wallet'
  | 'security';

export type NotificationRow = {
  id: string;
  user_id: string;
  type: string;
  category?: NotificationCategory;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  is_read: boolean;
  read_at?: string | null;
  action_url?: string | null;
  dedup_key?: string | null;
  created_at: string;
};

export type NotificationPreferencesRow = {
  user_id: string;
  donations_enabled: boolean;
  requests_enabled: boolean;
  pickup_enabled: boolean;
  organization_enabled: boolean;
  wallet_enabled: boolean;
  security_enabled: boolean;
  email_digest: boolean;
  created_at?: string;
  updated_at: string;
};

export type SavedItemRow = {
  user_id: string;
  donation_id: string;
  created_at: string;
};

export type ReportTargetType = 'donation' | 'user' | 'organization';
export type ReportStatus = 'open' | 'investigating' | 'resolved' | 'dismissed';

export type SafetyReportRow = {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
  description: string;
  evidence_path: string | null;
  status: ReportStatus;
  admin_resolution: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
};

export type AdminReportQueueItem = {
  id: string;
  reporter_alias: string;
  target_type: ReportTargetType;
  target_id: string;
  target_label: string;
  reason: string;
  description: string;
  evidence_path: string | null;
  status: ReportStatus;
  admin_resolution: string | null;
  resolved_at: string | null;
  created_at: string;
};

export type AdminDonationModerationItem = {
  id: string;
  title: string;
  category: DonationCategory;
  pricing_type: 'free' | 'low_price';
  price_amount: number;
  quantity_total: number;
  quantity_remaining: number;
  quantity_unit: string;
  pickup_city: string;
  status: DonationStatus;
  is_duplicate_flagged: boolean;
  donor_id: string;
  donor_name: string;
  expires_at: string;
  created_at: string;
};

export type AdminAuditLogRow = {
  id: string;
  admin_id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type AdminDashboardOverview = {
  window_days: number;
  generated_at: string;
  metrics: {
    total_users: number;
    donor_count: number;
    receiver_count: number;
    admin_count: number;
    suspended_users: number;
    pending_org_verifications: number;
    approved_orgs: number;
    active_donations: number;
    completed_donations: number;
    expired_donations: number;
    cancelled_donations: number;
    total_requests: number;
    successful_collections: number;
    non_food_paid_total: number;
    pending_escrow_total: number;
    pending_withdrawals_count: number;
    pending_withdrawals_amount: number;
    open_reports_count: number;
    food_donations_count: number;
    non_food_donations_count: number;
  };
  activity_series: Array<{
    day: string;
    donations_created: number;
    collections_verified: number;
  }>;
  category_breakdown: Array<{
    category: DonationCategory;
    count: number;
  }>;
  geo_activity: Array<{
    city: string;
    donations_count: number;
    collections_count: number;
  }>;
};

export type ActivityLogRow = {
  id: string;
  user_id: string;
  action_type: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string; email: string };
        Update: ProfileUpdateInput;
        Relationships: [];
      };
      organizations: {
        Row: OrganizationRow;
        Insert: Partial<OrganizationRow> & {
          owner_id: string;
          name: string;
          org_type: string;
          registration_number: string;
          authorized_person: string;
          official_email: string;
          phone: string;
          address: string;
          pincode: string;
        };
        Update: Partial<OrganizationRow>;
        Relationships: [];
      };
      organization_documents: {
        Row: OrganizationDocumentRow;
        Insert: {
          organization_id: string;
          doc_type: OrgDocType;
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
        };
        Update: Partial<OrganizationDocumentRow>;
        Relationships: [];
      };
      donations: {
        Row: DonationRow;
        Insert: Partial<DonationRow> & {
          donor_id: string;
          category: DonationCategory;
          title: string;
          description: string;
          quantity_total: number;
          quantity_remaining: number;
          quantity_unit: string;
          pickup_address: string;
          pickup_city: string;
          pickup_pincode: string;
          pickup_lat: number;
          pickup_lng: number;
          contact_name: string;
          contact_phone: string;
          pickup_timings: string;
          expires_at: string;
        };
        Update: Partial<DonationRow>;
        Relationships: [];
      };
      donation_media: {
        Row: DonationMediaRow;
        Insert: {
          donation_id: string;
          media_type: 'image' | 'video';
          storage_path: string;
          sort_order?: number;
          size_bytes: number;
        };
        Update: Partial<DonationMediaRow>;
        Relationships: [];
      };
      donation_requests: {
        Row: DonationRequestRow;
        Insert: Partial<DonationRequestRow> & {
          donation_id: string;
          requester_id: string;
          requested_quantity: number;
          preferred_pickup_time: string;
        };
        Update: Partial<DonationRequestRow>;
        Relationships: [];
      };
      sales_wallets: {
        Row: SalesWalletRow;
        Insert: Partial<SalesWalletRow> & { user_id: string };
        Update: Partial<SalesWalletRow>;
        Relationships: [];
      };
      wallet_transactions: {
        Row: WalletTransactionRow;
        Insert: Partial<WalletTransactionRow> & {
          wallet_user_id: string;
          type: WalletTxType;
          amount: number;
        };
        Update: Partial<WalletTransactionRow>;
        Relationships: [];
      };
      payout_requests: {
        Row: PayoutRequestRow;
        Insert: Partial<PayoutRequestRow> & {
          user_id: string;
          amount: number;
          payout_method: Record<string, unknown>;
        };
        Update: Partial<PayoutRequestRow>;
        Relationships: [];
      };
      non_food_payments: {
        Row: NonFoodPaymentRow;
        Insert: Partial<NonFoodPaymentRow> & {
          request_id: string;
          donation_id: string;
          payer_id: string;
          donor_id: string;
          amount: number;
          idempotency_key: string;
        };
        Update: Partial<NonFoodPaymentRow>;
        Relationships: [];
      };
      charity_donations: {
        Row: CharityDonationRow;
        Insert: Partial<CharityDonationRow> & {
          donor_id: string;
          organization_id: string;
          amount: number;
        };
        Update: Partial<CharityDonationRow>;
        Relationships: [];
      };
      financial_audit_logs: {
        Row: FinancialAuditLogRow;
        Insert: Partial<FinancialAuditLogRow> & {
          action: string;
          entity_type: string;
        };
        Update: Partial<FinancialAuditLogRow>;
        Relationships: [];
      };
      notifications: {
        Row: NotificationRow;
        Insert: Partial<NotificationRow> & {
          user_id: string;
          type: string;
          title: string;
          body: string;
        };
        Update: Partial<NotificationRow>;
        Relationships: [];
      };
      notification_preferences: {
        Row: NotificationPreferencesRow;
        Insert: Partial<NotificationPreferencesRow> & { user_id: string };
        Update: Partial<NotificationPreferencesRow>;
        Relationships: [];
      };
      saved_items: {
        Row: SavedItemRow;
        Insert: { user_id: string; donation_id: string };
        Update: Partial<SavedItemRow>;
        Relationships: [];
      };
      activity_logs: {
        Row: ActivityLogRow;
        Insert: {
          user_id: string;
          action_type: string;
          entity_type?: string | null;
          entity_id?: string | null;
          metadata?: Record<string, unknown>;
        };
        Update: Partial<ActivityLogRow>;
        Relationships: [];
      };
      reports: {
        Row: SafetyReportRow;
        Insert: Partial<SafetyReportRow> & {
          reporter_id: string;
          target_type: ReportTargetType;
          target_id: string;
          reason: string;
          description: string;
        };
        Update: Partial<SafetyReportRow>;
        Relationships: [];
      };
      admin_audit_logs: {
        Row: AdminAuditLogRow;
        Insert: {
          admin_id: string;
          action: string;
          target_type: string;
          target_id?: string | null;
          details?: Record<string, unknown>;
        };
        Update: Partial<AdminAuditLogRow>;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_review_organization: {
        Args: {
          p_org_id: string;
          p_decision: 'under_review' | 'approved' | 'rejected';
          p_reason?: string | null;
        };
        Returns: OrganizationRow;
      };
      publish_donation_listing: {
        Args: {
          p_donation_id: string;
        };
        Returns: DonationRow;
      };
      get_available_donations_nearby: {
        Args: {
          p_lat?: number | null;
          p_lng?: number | null;
          p_radius_km?: number;
          p_category?: string | null;
          p_search?: string | null;
        };
        Returns: NearbyDonationItem[];
      };
      get_donation_detail_safe: {
        Args: {
          p_donation_id: string;
        };
        Returns: DonationDetailSafe[];
      };
      create_donation_request: {
        Args: {
          p_donation_id: string;
          p_requested_quantity: number;
          p_beneficiary_count: number;
          p_purpose: string;
          p_preferred_pickup_time: string;
          p_note?: string;
        };
        Returns: DonationRequestRow;
      };
      respond_donation_request: {
        Args: {
          p_request_id: string;
          p_decision: 'accepted' | 'rejected';
          p_rejection_reason?: string | null;
        };
        Returns: DonationRequestRow;
      };
      cancel_donation_request: {
        Args: {
          p_request_id: string;
        };
        Returns: DonationRequestRow;
      };
      get_donor_incoming_requests: {
        Args: Record<string, never>;
        Returns: DonorIncomingRequestItem[];
      };
      get_receiver_my_requests: {
        Args: Record<string, never>;
        Returns: ReceiverMyRequestItem[];
      };
      mark_pickup_ready_and_issue_qr: {
        Args: {
          p_request_id: string;
        };
        Returns: PickupQrPass[];
      };
      verify_collection_qr: {
        Args: {
          p_token_or_code: string;
        };
        Returns: CollectionRow;
      };
      get_collection_history: {
        Args: Record<string, never>;
        Returns: CollectionHistoryItem[];
      };
      get_payable_non_food_requests: {
        Args: Record<string, never>;
        Returns: PayableNonFoodRequestItem[];
      };
      initiate_non_food_payment: {
        Args: {
          p_request_id: string;
          p_idempotency_key: string;
          p_provider?: string;
          p_simulate_outcome?: string;
        };
        Returns: NonFoodPaymentRow;
      };
      get_verified_charity_causes: {
        Args: Record<string, never>;
        Returns: VerifiedCharityCause[];
      };
      create_charity_contribution: {
        Args: {
          p_organization_id: string;
          p_amount: number;
          p_message?: string;
          p_idempotency_key?: string;
          p_provider?: string;
          p_simulate_outcome?: string;
        };
        Returns: CharityDonationRow;
      };
      request_wallet_withdrawal: {
        Args: {
          p_amount: number;
          p_method_type: 'upi' | 'bank_transfer';
          p_upi_id?: string | null;
          p_account_holder?: string | null;
          p_account_number?: string | null;
          p_ifsc_code?: string | null;
          p_bank_name?: string | null;
          p_idempotency_key?: string;
        };
        Returns: PayoutRequestRow;
      };
      admin_process_withdrawal: {
        Args: {
          p_payout_id: string;
          p_decision: 'processing' | 'completed' | 'rejected' | 'failed';
          p_reference_number?: string | null;
          p_reason?: string | null;
        };
        Returns: PayoutRequestRow;
      };
      admin_refund_non_food_payment: {
        Args: {
          p_payment_id: string;
          p_reason: string;
        };
        Returns: NonFoodPaymentRow;
      };
      mark_notification_read: {
        Args: {
          p_notification_id: string;
        };
        Returns: NotificationRow;
      };
      mark_all_notifications_read: {
        Args: Record<string, never>;
        Returns: number;
      };
      get_my_notification_preferences: {
        Args: Record<string, never>;
        Returns: NotificationPreferencesRow;
      };
      upsert_notification_preferences: {
        Args: {
          p_donations_enabled: boolean;
          p_requests_enabled: boolean;
          p_pickup_enabled: boolean;
          p_organization_enabled: boolean;
          p_wallet_enabled: boolean;
          p_email_digest?: boolean;
        };
        Returns: NotificationPreferencesRow;
      };
      dispatch_expiring_soon_notifications: {
        Args: Record<string, never>;
        Returns: number;
      };
      submit_safety_report: {
        Args: {
          p_target_type: ReportTargetType;
          p_target_id: string;
          p_reason: string;
          p_description: string;
          p_evidence_path?: string | null;
        };
        Returns: SafetyReportRow;
      };
      get_admin_reports_queue: {
        Args: Record<string, never>;
        Returns: AdminReportQueueItem[];
      };
      admin_resolve_report: {
        Args: {
          p_report_id: string;
          p_status: 'investigating' | 'resolved' | 'dismissed';
          p_admin_resolution?: string | null;
        };
        Returns: SafetyReportRow;
      };
      admin_set_user_restriction: {
        Args: {
          p_user_id: string;
          p_is_suspended: boolean;
          p_reason: string;
        };
        Returns: Profile;
      };
      get_admin_moderation_donations: {
        Args: Record<string, never>;
        Returns: AdminDonationModerationItem[];
      };
      admin_moderate_donation: {
        Args: {
          p_donation_id: string;
          p_decision: 'approve' | 'flag_duplicate' | 'remove';
          p_reason: string;
        };
        Returns: DonationRow;
      };
      get_admin_dashboard_overview: {
        Args: {
          p_days?: number;
        };
        Returns: AdminDashboardOverview;
      };
      switch_active_role: {
        Args: {
          p_active_role: ActiveDashboardRole;
        };
        Returns: Profile;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
