import { supabase } from '@/lib/supabase';
import {
  isFoodCategory,
  validateDonationMediaFile,
} from '@/lib/validation/donationSchemas';
import type {
  DonationCategory,
  DonationMediaRow,
  DonationRequestRow,
  DonationRow,
  NearbyDonationItem,
} from '@/types/database';

export interface DonationWithDetails {
  donation: DonationRow;
  media: DonationMediaRow[];
  requests: DonationRequestRow[];
}

export interface DonationWritePayload {
  category: DonationCategory;
  title: string;
  description: string;
  quantity_total: number;
  quantity_unit: string;
  pricing_type: 'free' | 'low_price';
  price_amount: number;
  category_details: Record<string, unknown>;
  pickup_address: string;
  pickup_city: string;
  pickup_pincode: string;
  pickup_lat: number;
  pickup_lng: number;
  contact_name: string;
  contact_phone: string;
  pickup_timings: string;
  collection_instructions?: string;
  expires_at: string;
}

export function getDonationMediaUrl(storagePath: string): string {
  if (!supabase) return '';
  const { data } = supabase.storage.from('donation-media').getPublicUrl(storagePath);
  return data.publicUrl;
}

export async function fetchDonorDonationsWithDetails(
  donorId: string
): Promise<DonationWithDetails[]> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data: donations, error: donErr } = await supabase
    .from('donations')
    .select('*')
    .eq('donor_id', donorId)
    .order('updated_at', { ascending: false });

  if (donErr) throw new Error(donErr.message);
  if (!donations || donations.length === 0) return [];

  const donationIds = donations.map((d) => d.id);

  const [mediaRes, reqRes] = await Promise.all([
    supabase
      .from('donation_media')
      .select('*')
      .in('donation_id', donationIds)
      .order('sort_order', { ascending: true }),
    supabase
      .from('donation_requests')
      .select('*')
      .in('donation_id', donationIds)
      .order('created_at', { ascending: false }),
  ]);

  if (mediaRes.error) throw new Error(mediaRes.error.message);
  if (reqRes.error) throw new Error(reqRes.error.message);

  const mediaByDonation = new Map<string, DonationMediaRow[]>();
  for (const m of mediaRes.data ?? []) {
    const arr = mediaByDonation.get(m.donation_id) ?? [];
    arr.push(m);
    mediaByDonation.set(m.donation_id, arr);
  }

  const reqsByDonation = new Map<string, DonationRequestRow[]>();
  for (const r of reqRes.data ?? []) {
    const arr = reqsByDonation.get(r.donation_id) ?? [];
    arr.push(r);
    reqsByDonation.set(r.donation_id, arr);
  }

  return donations.map((donation) => ({
    donation,
    media: mediaByDonation.get(donation.id) ?? [],
    requests: reqsByDonation.get(donation.id) ?? [],
  }));
}

export async function fetchDonationById(
  donationId: string
): Promise<{ donation: DonationRow; media: DonationMediaRow[] }> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const [donRes, mediaRes] = await Promise.all([
    supabase.from('donations').select('*').eq('id', donationId).single(),
    supabase
      .from('donation_media')
      .select('*')
      .eq('donation_id', donationId)
      .order('sort_order', { ascending: true }),
  ]);

  if (donRes.error || !donRes.data) {
    throw new Error(donRes.error?.message ?? 'Donation not found.');
  }
  if (mediaRes.error) throw new Error(mediaRes.error.message);

  return { donation: donRes.data, media: mediaRes.data ?? [] };
}

export async function saveDonationRecord(params: {
  donorId: string;
  existingId?: string | null;
  payload: DonationWritePayload;
}): Promise<DonationRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  // Food categories MUST always be free
  const foodLocked = isFoodCategory(params.payload.category);
  const safePricing = foodLocked ? 'free' : params.payload.pricing_type;
  const safePrice = foodLocked ? 0 : params.payload.pricing_type === 'free' ? 0 : params.payload.price_amount;

  const rowData = {
    donor_id: params.donorId,
    category: params.payload.category,
    title: params.payload.title.trim(),
    description: params.payload.description.trim(),
    quantity_total: params.payload.quantity_total,
    quantity_remaining: params.payload.quantity_total,
    quantity_unit: params.payload.quantity_unit,
    pricing_type: safePricing,
    price_amount: safePrice,
    category_details: params.payload.category_details,
    pickup_address: params.payload.pickup_address.trim(),
    pickup_city: params.payload.pickup_city.trim(),
    pickup_pincode: params.payload.pickup_pincode.trim(),
    pickup_lat: params.payload.pickup_lat,
    pickup_lng: params.payload.pickup_lng,
    contact_name: params.payload.contact_name.trim(),
    contact_phone: params.payload.contact_phone.trim(),
    pickup_timings: params.payload.pickup_timings.trim(),
    collection_instructions: (params.payload.collection_instructions ?? '').trim(),
    expires_at: new Date(params.payload.expires_at).toISOString(),
  };

  if (params.existingId) {
    const { data, error } = await supabase
      .from('donations')
      .update(rowData)
      .eq('id', params.existingId)
      .eq('donor_id', params.donorId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  const { data, error } = await supabase
    .from('donations')
    .insert({ ...rowData, status: 'draft' })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function publishDonationListing(donationId: string): Promise<DonationRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('publish_donation_listing', {
    p_donation_id: donationId,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function uploadDonationMediaFile(params: {
  donorId: string;
  donationId: string;
  mediaType: 'image' | 'video';
  file: File;
  sortOrder: number;
  onProgress?: (percent: number) => void;
}): Promise<DonationMediaRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const validationError = validateDonationMediaFile(params.file, params.mediaType);
  if (validationError) throw new Error(validationError);

  params.onProgress?.(20);
  const ext = params.file.name.split('.').pop()?.toLowerCase() ?? (params.mediaType === 'image' ? 'jpg' : 'mp4');
  const storagePath = `${params.donorId}/${params.donationId}/${params.mediaType}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('donation-media')
    .upload(storagePath, params.file, {
      upsert: false,
      contentType: params.file.type,
    });

  if (uploadErr) throw new Error(uploadErr.message);

  params.onProgress?.(75);
  const { data: mediaRow, error: insertErr } = await supabase
    .from('donation_media')
    .insert({
      donation_id: params.donationId,
      media_type: params.mediaType,
      storage_path: storagePath,
      sort_order: params.sortOrder,
      size_bytes: params.file.size,
    })
    .select('*')
    .single();

  if (insertErr) throw new Error(insertErr.message);
  params.onProgress?.(100);
  return mediaRow;
}

export async function deleteDonationMediaFile(
  media: DonationMediaRow
): Promise<void> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { error } = await supabase
    .from('donation_media')
    .delete()
    .eq('id', media.id);
  if (error) throw new Error(error.message);

  await supabase.storage.from('donation-media').remove([media.storage_path]);
}

export async function cancelDonationListing(
  donationId: string,
  donorId: string
): Promise<DonationRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase
    .from('donations')
    .update({ status: 'cancelled' })
    .eq('id', donationId)
    .eq('donor_id', donorId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function toggleDonationAvailability(
  donationId: string,
  donorId: string,
  nextStatus: 'active' | 'draft'
): Promise<DonationRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  if (nextStatus === 'active') {
    return publishDonationListing(donationId);
  }

  const { data, error } = await supabase
    .from('donations')
    .update({ status: 'draft' })
    .eq('id', donationId)
    .eq('donor_id', donorId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function deleteDonationDraft(
  donationId: string,
  donorId: string
): Promise<void> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { error } = await supabase
    .from('donations')
    .delete()
    .eq('id', donationId)
    .eq('donor_id', donorId)
    .eq('status', 'draft');

  if (error) throw new Error(error.message);
}

export async function fetchAvailableDonationsNearby(params?: {
  lat?: number | null;
  lng?: number | null;
  radiusKm?: number;
  category?: string | null;
  search?: string | null;
}): Promise<NearbyDonationItem[]> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.rpc('get_available_donations_nearby', {
    p_lat: params?.lat ?? null,
    p_lng: params?.lng ?? null,
    p_radius_km: params?.radiusKm ?? 15,
    p_category: params?.category || null,
    p_search: params?.search?.trim() || null,
  });

  if (error) throw new Error(error.message);
  return data ?? [];
}
