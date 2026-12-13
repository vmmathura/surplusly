import { supabase } from '@/lib/supabase';
import type {
  CollectionHistoryItem,
  CollectionRow,
  PickupQrPass,
} from '@/types/database';

export async function markPickupReadyAndIssueQr(
  requestId: string
): Promise<PickupQrPass> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('mark_pickup_ready_and_issue_qr', {
    p_request_id: requestId,
  });

  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    throw new Error('Could not generate pickup QR pass.');
  }
  return row as PickupQrPass;
}

export async function verifyCollectionQr(
  tokenOrCode: string
): Promise<CollectionRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const trimmed = tokenOrCode.trim();
  if (!trimmed) {
    throw new Error('Scan a QR code or enter the pickup verification code.');
  }

  const { data, error } = await supabase.rpc('verify_collection_qr', {
    p_token_or_code: trimmed,
  });

  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error('Collection verification returned no confirmation record.');
  }
  return data;
}

export async function fetchCollectionHistory(): Promise<CollectionHistoryItem[]> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('get_collection_history', {});
  if (error) throw new Error(error.message);
  return data ?? [];
}
