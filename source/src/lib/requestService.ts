import { supabase } from '@/lib/supabase';
import type {
  DonationDetailSafe,
  DonationRequestRow,
  DonorIncomingRequestItem,
  ReceiverMyRequestItem,
} from '@/types/database';

export async function fetchDonationDetailSafe(
  donationId: string
): Promise<DonationDetailSafe> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('get_donation_detail_safe', {
    p_donation_id: donationId,
  });

  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) {
    throw new Error('Donation is unavailable, expired, or you do not have access.');
  }
  return row;
}

export async function submitDonationRequest(params: {
  donationId: string;
  requestedQuantity: number;
  beneficiaryCount: number;
  purpose: string;
  preferredPickupTime: string;
  note?: string;
}): Promise<DonationRequestRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('create_donation_request', {
    p_donation_id: params.donationId,
    p_requested_quantity: params.requestedQuantity,
    p_beneficiary_count: params.beneficiaryCount,
    p_purpose: params.purpose.trim(),
    p_preferred_pickup_time: params.preferredPickupTime.trim(),
    p_note: params.note?.trim() ?? '',
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchDonorIncomingRequests(): Promise<DonorIncomingRequestItem[]> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('get_donor_incoming_requests', {});
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function respondToDonationRequest(params: {
  requestId: string;
  decision: 'accepted' | 'rejected';
  rejectionReason?: string;
}): Promise<DonationRequestRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  if (params.decision === 'rejected' && !(params.rejectionReason ?? '').trim()) {
    throw new Error('A rejection reason is required.');
  }

  const { data, error } = await supabase.rpc('respond_donation_request', {
    p_request_id: params.requestId,
    p_decision: params.decision,
    p_rejection_reason: params.rejectionReason?.trim() || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchReceiverMyRequests(): Promise<ReceiverMyRequestItem[]> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('get_receiver_my_requests', {});
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function cancelMyDonationRequest(
  requestId: string
): Promise<DonationRequestRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('cancel_donation_request', {
    p_request_id: requestId,
  });

  if (error) throw new Error(error.message);
  return data;
}
