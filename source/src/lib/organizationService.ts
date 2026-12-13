import { supabase } from '@/lib/supabase';
import {
  validateOrgDocumentFile,
  type OrganizationFormValues,
} from '@/lib/validation/organizationSchemas';
import type {
  OrgDocType,
  OrganizationDocumentRow,
  OrganizationRow,
} from '@/types/database';

export interface OrganizationWithDocs {
  organization: OrganizationRow | null;
  documents: OrganizationDocumentRow[];
}

export interface AdminOrganizationQueueItem extends OrganizationRow {
  documents: OrganizationDocumentRow[];
}

export async function fetchMyOrganizationWithDocs(
  userId: string
): Promise<OrganizationWithDocs> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data: org, error: orgErr } = await supabase
    .from('organizations')
    .select('*')
    .eq('owner_id', userId)
    .maybeSingle();

  if (orgErr) throw new Error(orgErr.message);
  if (!org) return { organization: null, documents: [] };

  const { data: docs, error: docsErr } = await supabase
    .from('organization_documents')
    .select('*')
    .eq('organization_id', org.id)
    .order('uploaded_at', { ascending: false });

  if (docsErr) throw new Error(docsErr.message);

  return { organization: org, documents: docs ?? [] };
}

export async function saveOrganizationDetails(params: {
  userId: string;
  existingOrgId?: string | null;
  values: {
    name: string;
    org_type: OrganizationFormValues['org_type'];
    registration_number: string;
    year_established?: number | '' | null;
    about?: string;
    authorized_person: string;
    official_email: string;
    phone: string;
    address: string;
    pincode: string;
    latitude: number | null;
    longitude: number | null;
  };
  intent: 'draft' | 'pending';
}): Promise<OrganizationRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  // Never allow client code to request 'approved' or 'under_review'
  const safeStatus = params.intent === 'pending' ? 'pending' : 'draft';
  const yearVal =
    params.values.year_established === '' || params.values.year_established == null
      ? null
      : Number(params.values.year_established);

  const payload = {
    owner_id: params.userId,
    name: params.values.name.trim(),
    org_type: params.values.org_type,
    registration_number: params.values.registration_number.trim(),
    year_established: yearVal,
    about: (params.values.about ?? '').trim(),
    authorized_person: params.values.authorized_person.trim(),
    official_email: params.values.official_email.trim(),
    phone: params.values.phone.trim(),
    address: params.values.address.trim(),
    pincode: params.values.pincode.trim(),
    latitude: params.values.latitude,
    longitude: params.values.longitude,
    verification_status: safeStatus as 'draft' | 'pending',
  };

  let savedOrg: OrganizationRow | null = null;

  if (params.existingOrgId) {
    const { data, error } = await supabase
      .from('organizations')
      .update(payload)
      .eq('id', params.existingOrgId)
      .eq('owner_id', params.userId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    savedOrg = data;
  } else {
    const { data, error } = await supabase
      .from('organizations')
      .insert(payload)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    savedOrg = data;
  }

  if (safeStatus === 'pending') {
    await supabase.from('activity_logs').insert({
      user_id: params.userId,
      action_type: 'organization_verification_submitted',
      entity_type: 'organization',
      entity_id: savedOrg.id,
      metadata: { organization_name: savedOrg.name },
    });
  }

  return savedOrg;
}

export async function uploadOrganizationDocument(params: {
  userId: string;
  organizationId: string;
  docType: OrgDocType;
  file: File;
  existingDoc?: OrganizationDocumentRow | null;
  onProgress?: (percent: number) => void;
}): Promise<OrganizationDocumentRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const validationError = validateOrgDocumentFile(params.file, 'kyc');
  if (validationError) throw new Error(validationError);

  params.onProgress?.(20);

  const ext = params.file.name.split('.').pop()?.toLowerCase() ?? 'pdf';
  const storagePath = `${params.userId}/${params.organizationId}/${params.docType}-${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('org-documents')
    .upload(storagePath, params.file, {
      upsert: false,
      contentType: params.file.type,
    });

  if (uploadErr) throw new Error(uploadErr.message);

  params.onProgress?.(70);

  if (params.existingDoc) {
    await supabase
      .from('organization_documents')
      .delete()
      .eq('id', params.existingDoc.id);
    await supabase.storage
      .from('org-documents')
      .remove([params.existingDoc.storage_path]);
  }

  const { data: docRow, error: insertErr } = await supabase
    .from('organization_documents')
    .insert({
      organization_id: params.organizationId,
      doc_type: params.docType,
      storage_path: storagePath,
      file_name: params.file.name,
      mime_type: params.file.type,
      size_bytes: params.file.size,
    })
    .select('*')
    .single();

  if (insertErr) throw new Error(insertErr.message);

  params.onProgress?.(100);
  return docRow;
}

export async function uploadOrganizationLogo(params: {
  userId: string;
  organizationId: string;
  file: File;
  onProgress?: (percent: number) => void;
}): Promise<string> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const validationError = validateOrgDocumentFile(params.file, 'logo');
  if (validationError) throw new Error(validationError);

  params.onProgress?.(25);
  const ext = params.file.name.split('.').pop()?.toLowerCase() ?? 'png';
  const storagePath = `${params.userId}/org-logo-${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('avatars')
    .upload(storagePath, params.file, {
      upsert: true,
      contentType: params.file.type,
    });

  if (uploadErr) throw new Error(uploadErr.message);
  params.onProgress?.(75);

  const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(storagePath);
  const logoUrl = urlData.publicUrl;

  const { error: updateErr } = await supabase
    .from('organizations')
    .update({ logo_url: logoUrl })
    .eq('id', params.organizationId)
    .eq('owner_id', params.userId);

  if (updateErr) throw new Error(updateErr.message);

  params.onProgress?.(100);
  return logoUrl;
}

export async function getSignedOrgDocumentUrl(
  storagePath: string,
  expiresInSeconds = 120
): Promise<string> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.storage
    .from('org-documents')
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'Could not generate signed document URL.');
  }

  return data.signedUrl;
}

export async function fetchAdminOrganizationQueue(): Promise<AdminOrganizationQueueItem[]> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data: orgs, error: orgErr } = await supabase
    .from('organizations')
    .select('*')
    .order('updated_at', { ascending: false });

  if (orgErr) throw new Error(orgErr.message);
  if (!orgs || orgs.length === 0) return [];

  const orgIds = orgs.map((o) => o.id);
  const { data: docs, error: docsErr } = await supabase
    .from('organization_documents')
    .select('*')
    .in('organization_id', orgIds);

  if (docsErr) throw new Error(docsErr.message);

  const docsByOrg = new Map<string, OrganizationDocumentRow[]>();
  for (const doc of docs ?? []) {
    const existing = docsByOrg.get(doc.organization_id) ?? [];
    existing.push(doc);
    docsByOrg.set(doc.organization_id, existing);
  }

  return orgs.map((org) => ({
    ...org,
    documents: docsByOrg.get(org.id) ?? [],
  }));
}

export async function reviewOrganizationAsAdmin(params: {
  orgId: string;
  decision: 'under_review' | 'approved' | 'rejected';
  reason?: string;
}): Promise<OrganizationRow> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  if (params.decision === 'rejected' && !(params.reason ?? '').trim()) {
    throw new Error('Rejection reason is required.');
  }

  const { data, error } = await supabase.rpc('admin_review_organization', {
    p_org_id: params.orgId,
    p_decision: params.decision,
    p_reason: params.reason?.trim() || null,
  });

  if (error) throw new Error(error.message);
  return data;
}
