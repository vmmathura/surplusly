import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Loader2,
  MapPin,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { SurpluslyLogo } from '@/components/brand/SurpluslyLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchMyOrganizationWithDocs,
  getSignedOrgDocumentUrl,
  saveOrganizationDetails,
  uploadOrganizationDocument,
  uploadOrganizationLogo,
} from '@/lib/organizationService';
import {
  ORGANIZATION_TYPES,
  getOrgStatusPresentation,
  organizationSubmitSchema,
  validateOrgDocumentFile,
  type OrganizationFormValues,
} from '@/lib/validation/organizationSchemas';
import type {
  OrgDocType,
  OrganizationDocumentRow,
  OrganizationRow,
} from '@/types/database';

type UploadProgressMap = Partial<Record<OrgDocType | 'logo', number>>;

export const OrganizationVerificationPage: React.FC = () => {
  const { user, profile, refreshProfile } = useAuth();

  const [org, setOrg] = useState<OrganizationRow | null>(null);
  const [documents, setDocuments] = useState<OrganizationDocumentRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationFormValues['org_type']>('Shelter Home');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [yearEstablished, setYearEstablished] = useState('');
  const [about, setAbout] = useState('');
  const [authorizedPerson, setAuthorizedPerson] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [uploadProgress, setUploadProgress] = useState<UploadProgressMap>({});
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);

  const populateForm = useCallback((loadedOrg: OrganizationRow | null) => {
    if (!loadedOrg) return;
    setName(loadedOrg.name);
    setOrgType(loadedOrg.org_type as OrganizationFormValues['org_type']);
    setRegistrationNumber(loadedOrg.registration_number);
    setYearEstablished(loadedOrg.year_established ? String(loadedOrg.year_established) : '');
    setAbout(loadedOrg.about ?? '');
    setAuthorizedPerson(loadedOrg.authorized_person);
    setOfficialEmail(loadedOrg.official_email);
    setPhone(loadedOrg.phone);
    setAddress(loadedOrg.address);
    setPincode(loadedOrg.pincode);
    setLatitude(loadedOrg.latitude != null ? String(loadedOrg.latitude) : '');
    setLongitude(loadedOrg.longitude != null ? String(loadedOrg.longitude) : '');
  }, []);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetchMyOrganizationWithDocs(user.id);
      setOrg(res.organization);
      setDocuments(res.documents);
      populateForm(res.organization);
      if (!res.organization && profile) {
        setAuthorizedPerson(profile.full_name || '');
        setOfficialEmail(profile.email || '');
        setPhone(profile.phone || '');
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load organization profile.',
      });
    } finally {
      setLoading(false);
    }
  }, [populateForm, profile, user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const statusInfo = getOrgStatusPresentation(org?.verification_status);
  const isLocked =
    org?.verification_status === 'under_review' ||
    org?.verification_status === 'approved';

  const docByType = new Map(documents.map((d) => [d.doc_type, d]));
  const hasGovReg = docByType.has('gov_registration');
  const hasAuthProof = docByType.has('authorization_proof');

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setStatusMessage({
        type: 'error',
        text: 'Browser geolocation is unavailable. Enter latitude and longitude manually.',
      });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setLocating(false);
        setStatusMessage({
          type: 'error',
          text: 'Could not read device location. Please enter coordinates manually.',
        });
      }
    );
  };

  const ensureOrgExistsForUpload = async (): Promise<OrganizationRow> => {
    if (org) return org;
    if (!user) throw new Error('Authentication required.');

    const parsed = organizationSubmitSchema.safeParse({
      name: name.trim() || 'Draft Organization',
      org_type: orgType,
      registration_number: registrationNumber.trim() || `DRAFT-${user.id.slice(0, 6)}`,
      year_established: yearEstablished,
      about,
      authorized_person: authorizedPerson.trim() || profile?.full_name || 'Authorized Member',
      official_email: officialEmail.trim() || profile?.email || 'org@example.com',
      phone: phone.trim() || profile?.phone || '+910000000000',
      address: address.trim() || 'Draft Address Pending',
      pincode: pincode.trim() || '000000',
      latitude: latitude === '' ? 11.0168 : Number(latitude),
      longitude: longitude === '' ? 76.9558 : Number(longitude),
    });

    if (!parsed.success) {
      throw new Error('Save basic organization details first before uploading documents.');
    }

    const created = await saveOrganizationDetails({
      userId: user.id,
      values: {
        ...parsed.data,
        year_established: parsed.data.year_established ?? '',
      },
      intent: 'draft',
    });
    setOrg(created);
    return created;
  };

  const handleDocUpload = async (docType: OrgDocType, file: File) => {
    if (!user || isLocked) return;
    setStatusMessage(null);

    const fileErr = validateOrgDocumentFile(file, 'kyc');
    if (fileErr) {
      setStatusMessage({ type: 'error', text: fileErr });
      return;
    }

    try {
      setUploadProgress((prev) => ({ ...prev, [docType]: 10 }));
      const activeOrg = await ensureOrgExistsForUpload();
      const uploaded = await uploadOrganizationDocument({
        userId: user.id,
        organizationId: activeOrg.id,
        docType,
        file,
        existingDoc: docByType.get(docType) ?? null,
        onProgress: (pct) => setUploadProgress((prev) => ({ ...prev, [docType]: pct })),
      });
      setDocuments((prev) => [
        uploaded,
        ...prev.filter((item) => item.doc_type !== docType),
      ]);
      setStatusMessage({
        type: 'success',
        text: `${file.name} uploaded securely to private storage. Submit application for manual Admin review.`,
      });
      await refreshProfile();
    } catch (err) {
      setUploadProgress((prev) => ({ ...prev, [docType]: undefined }));
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Document upload failed.',
      });
    }
  };

  const handleLogoUpload = async (file: File) => {
    if (!user || isLocked) return;
    setStatusMessage(null);
    const fileErr = validateOrgDocumentFile(file, 'logo');
    if (fileErr) {
      setStatusMessage({ type: 'error', text: fileErr });
      return;
    }

    try {
      setUploadProgress((prev) => ({ ...prev, logo: 10 }));
      const activeOrg = await ensureOrgExistsForUpload();
      const logoUrl = await uploadOrganizationLogo({
        userId: user.id,
        organizationId: activeOrg.id,
        file,
        onProgress: (pct) => setUploadProgress((prev) => ({ ...prev, logo: pct })),
      });
      setOrg((prev) => (prev ? { ...prev, logo_url: logoUrl } : prev));
      setStatusMessage({ type: 'success', text: 'Organization logo uploaded.' });
    } catch (err) {
      setUploadProgress((prev) => ({ ...prev, logo: undefined }));
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Logo upload failed.',
      });
    }
  };

  const handlePreviewPrivateDoc = async (doc: OrganizationDocumentRow) => {
    try {
      const signedUrl = await getSignedOrgDocumentUrl(doc.storage_path, 120);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to generate signed preview link.',
      });
    }
  };

  const handleSave = async (intent: 'draft' | 'pending') => {
    if (!user || isLocked) return;
    setStatusMessage(null);

    if (intent === 'pending') {
      const parsed = organizationSubmitSchema.safeParse({
        name,
        org_type: orgType,
        registration_number: registrationNumber,
        year_established: yearEstablished,
        about,
        authorized_person: authorizedPerson,
        official_email: officialEmail,
        phone,
        address,
        pincode,
        latitude,
        longitude,
      });

      if (!parsed.success) {
        const errs: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? 'form');
          if (!errs[key]) errs[key] = issue.message;
        }
        setFieldErrors(errs);
        setStatusMessage({
          type: 'error',
          text: 'Please fix the highlighted fields before submitting for verification.',
        });
        return;
      }

      if (!hasGovReg || !hasAuthProof) {
        setStatusMessage({
          type: 'error',
          text: 'Upload both Government Registration Certificate and Organization ID / Authorization Proof before submitting.',
        });
        return;
      }

      setFieldErrors({});
      setSubmitting(true);
      try {
        const saved = await saveOrganizationDetails({
          userId: user.id,
          existingOrgId: org?.id ?? null,
          values: {
            ...parsed.data,
            year_established: parsed.data.year_established ?? '',
          },
          intent: 'pending',
        });
        setOrg(saved);
        await refreshProfile();
        setStatusMessage({
          type: 'success',
          text: 'Submitted for manual Admin verification. Your status is now Pending.',
        });
      } catch (err) {
        setStatusMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'Submission failed.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Save Draft
    if (name.trim().length < 2 || registrationNumber.trim().length < 2) {
      setStatusMessage({
        type: 'error',
        text: 'Enter at least Organization Name and Registration Number to save a draft.',
      });
      return;
    }

    setFieldErrors({});
    setSavingDraft(true);
    try {
      const saved = await saveOrganizationDetails({
        userId: user.id,
        existingOrgId: org?.id ?? null,
        values: {
          name,
          org_type: orgType,
          registration_number: registrationNumber,
          year_established: yearEstablished ? Number(yearEstablished) : '',
          about,
          authorized_person: authorizedPerson || profile?.full_name || 'Authorized Person',
          official_email: officialEmail || profile?.email || '',
          phone: phone || profile?.phone || '',
          address,
          pincode,
          latitude: latitude !== '' && !Number.isNaN(Number(latitude)) ? Number(latitude) : null,
          longitude: longitude !== '' && !Number.isNaN(Number(longitude)) ? Number(longitude) : null,
        },
        intent: 'draft',
      });
      setOrg(saved);
      await refreshProfile();
      setStatusMessage({ type: 'success', text: 'Organization draft saved.' });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save draft.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  if (loading) {
    return (
      <Card padding="lg">
        <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
          <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
          Loading organization verification details...
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner (Reference #3) */}
      <Card variant="mint" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="hidden shrink-0 rounded-2xl border border-border-subtle bg-[#F2F7FA] p-1.5 shadow-sm sm:block">
              <SurpluslyLogo size="sm" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand-teal" />
                <h1 className="text-2xl font-extrabold text-brand-navy">
                  Organization Verification
                </h1>
              </div>
              <p className="mt-1 text-sm text-muted">
                Help us verify your organization to unlock donation claims, 15 km match
                alerts, and charitable support.
              </p>
            </div>
          </div>

          <Link
            to="/organization/status"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold text-brand-navy shadow-sm hover:bg-surface-canvas"
          >
            Track Status
            <ArrowRight className="h-3.5 w-3.5 text-brand-blue" />
          </Link>
        </div>
      </Card>

      {/* Verification Status Banner */}
      <Card padding="md">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-blue-soft text-brand-blue">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-muted">Verification Status</span>
                <Badge variant={statusInfo.badgeVariant}>{statusInfo.label}</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">{statusInfo.description}</p>
              {org?.verification_status === 'rejected' && org.rejection_reason && (
                <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  Admin Feedback: {org.rejection_reason}
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {statusMessage && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs font-medium ${
            statusMessage.type === 'success'
              ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Main Two-Column Form (Reference #3) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Basic Info + Document Uploader */}
        <div className="space-y-6 xl:col-span-7">
          <Card padding="lg">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-brand-blue" />
              <h2 className="text-base font-extrabold text-brand-navy">Basic Information</h2>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Organization Name *"
                placeholder="e.g. Shelter Home for Elderly & Children"
                value={name}
                disabled={isLocked}
                onChange={(e) => setName(e.target.value)}
                error={fieldErrors.name}
              />

              <div>
                <label
                  htmlFor="org-type"
                  className="mb-1.5 block text-xs font-semibold text-brand-navy"
                >
                  Organization Type *
                </label>
                <select
                  id="org-type"
                  value={orgType}
                  disabled={isLocked}
                  onChange={(e) =>
                    setOrgType(e.target.value as OrganizationFormValues['org_type'])
                  }
                  className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15 disabled:bg-surface-canvas"
                >
                  {ORGANIZATION_TYPES.map((typeOption) => (
                    <option key={typeOption} value={typeOption}>
                      {typeOption}
                    </option>
                  ))}
                </select>
                {fieldErrors.org_type && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.org_type}</p>
                )}
              </div>

              <Input
                label="Registration Number *"
                placeholder="e.g. TN/2025/04789"
                value={registrationNumber}
                disabled={isLocked}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                error={fieldErrors.registration_number}
              />

              <Input
                label="Year of Establishment"
                type="number"
                placeholder="e.g. 2015"
                value={yearEstablished}
                disabled={isLocked}
                onChange={(e) => setYearEstablished(e.target.value)}
                error={fieldErrors.year_established}
              />
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="org-about"
                  className="block text-xs font-semibold text-brand-navy"
                >
                  About Your Organization
                </label>
                <span className="text-[11px] text-muted">{about.length}/500</span>
              </div>
              <textarea
                id="org-about"
                rows={3}
                maxLength={500}
                disabled={isLocked}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Describe your mission, beneficiaries, and daily needs..."
                className="w-full rounded-xl border border-border-subtle bg-white p-3 text-sm text-brand-navy placeholder:text-muted/75 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15 disabled:bg-surface-canvas"
              />
            </div>
          </Card>

          {/* 2x2 Document Verification Grid */}
          <Card padding="lg">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-brand-blue" />
                <h2 className="text-base font-extrabold text-brand-navy">
                  Document Verification
                </h2>
              </div>
              <Badge variant="mint">Private Bucket (`org-documents`)</Badge>
            </div>
            <p className="mt-1 text-xs text-muted">
              Uploaded documents are stored privately and reviewed manually by Admins. Uploading
              never auto-verifies an organization.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(
                [
                  {
                    type: 'gov_registration' as OrgDocType,
                    title: 'Government Registration Certificate *',
                    req: 'PDF, JPG or PNG (Max 5MB)',
                  },
                  {
                    type: 'authorization_proof' as OrgDocType,
                    title: 'Organization ID / Authorization Proof *',
                    req: 'PDF, JPG or PNG (Max 5MB)',
                  },
                  {
                    type: 'fssai_certificate' as OrgDocType,
                    title: 'FSSAI Certificate (If Applicable)',
                    req: 'PDF, JPG or PNG (Max 5MB)',
                  },
                ] as const
              ).map((slot) => {
                const existing = docByType.get(slot.type);
                const progress = uploadProgress[slot.type];

                return (
                  <div
                    key={slot.type}
                    className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface-subtle p-4"
                  >
                    <div>
                      <p className="text-xs font-bold text-brand-navy">{slot.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{slot.req}</p>

                      {existing && (
                        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#cdece5] bg-white px-2.5 py-2 text-[11px]">
                          <span className="truncate font-semibold text-[#007B68]">
                            {existing.file_name}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handlePreviewPrivateDoc(existing)}
                            className="inline-flex shrink-0 items-center gap-1 font-bold text-brand-blue hover:underline"
                          >
                            View
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        </div>
                      )}

                      {progress != null && progress < 100 && (
                        <div className="mt-2.5">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                            <div
                              className="h-full bg-brand-cerulean transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[10px] font-semibold text-brand-blue">
                            Uploading... {progress}%
                          </p>
                        </div>
                      )}
                    </div>

                    <label
                      className={`mt-3 inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-white px-3 text-xs font-semibold text-brand-navy transition-colors ${
                        isLocked
                          ? 'cursor-not-allowed opacity-60'
                          : 'cursor-pointer hover:bg-brand-blue-soft/60'
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5 text-brand-blue" />
                      {existing ? 'Replace File' : 'Upload File'}
                      <input
                        type="file"
                        accept=".pdf,image/png,image/jpeg"
                        disabled={isLocked}
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) void handleDocUpload(slot.type, f);
                        }}
                      />
                    </label>
                  </div>
                );
              })}

              {/* 4th Grid Slot: Optional Organization Logo */}
              <div className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface-subtle p-4">
                <div>
                  <p className="text-xs font-bold text-brand-navy">Organization Logo</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Optional · PNG, JPG or WEBP (Max 2MB)
                  </p>
                  {org?.logo_url && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <img
                        src={org.logo_url}
                        alt="Organization logo"
                        className="h-9 w-9 rounded-lg border border-border-subtle object-cover"
                      />
                      <span className="text-[11px] font-semibold text-[#007B68]">
                        Logo uploaded
                      </span>
                    </div>
                  )}
                </div>

                <label
                  className={`mt-3 inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-white px-3 text-xs font-semibold text-brand-navy transition-colors ${
                    isLocked
                      ? 'cursor-not-allowed opacity-60'
                      : 'cursor-pointer hover:bg-brand-blue-soft/60'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5 text-brand-teal" />
                  {org?.logo_url ? 'Replace Logo' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={isLocked}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleLogoUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column: Contact Info + Geolocation + Trust Checklist */}
        <div className="space-y-6 xl:col-span-5">
          <Card padding="lg">
            <h2 className="text-base font-extrabold text-brand-navy">Contact Information</h2>

            <div className="mt-4 space-y-4">
              <Input
                label="Authorized Person Name *"
                placeholder="e.g. Revathi S"
                value={authorizedPerson}
                disabled={isLocked}
                onChange={(e) => setAuthorizedPerson(e.target.value)}
                error={fieldErrors.authorized_person}
              />

              <Input
                label="Official Email Address *"
                type="email"
                placeholder="shelterhome@example.org"
                value={officialEmail}
                disabled={isLocked}
                onChange={(e) => setOfficialEmail(e.target.value)}
                error={fieldErrors.official_email}
              />

              <Input
                label="Mobile Number *"
                placeholder="+91 98765 43210"
                value={phone}
                disabled={isLocked}
                onChange={(e) => setPhone(e.target.value)}
                error={fieldErrors.phone}
              />

              <Input
                label="Full Address *"
                placeholder="123 Welfare Street, Coimbatore"
                value={address}
                disabled={isLocked}
                onChange={(e) => setAddress(e.target.value)}
                error={fieldErrors.address}
              />

              <Input
                label="Pincode *"
                placeholder="641001"
                value={pincode}
                disabled={isLocked}
                onChange={(e) => setPincode(e.target.value)}
                error={fieldErrors.pincode}
              />

              <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy">
                    <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                    Location for 15 km Matching *
                  </span>
                  <button
                    type="button"
                    disabled={isLocked || locating}
                    onClick={handleDetectLocation}
                    className="text-xs font-bold text-brand-blue hover:underline disabled:opacity-60"
                  >
                    {locating ? 'Locating...' : 'Use Current Location'}
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Input
                    label="Latitude *"
                    placeholder="11.0168"
                    value={latitude}
                    disabled={isLocked}
                    onChange={(e) => setLatitude(e.target.value)}
                    error={fieldErrors.latitude}
                  />
                  <Input
                    label="Longitude *"
                    placeholder="76.9558"
                    value={longitude}
                    disabled={isLocked}
                    onChange={(e) => setLongitude(e.target.value)}
                    error={fieldErrors.longitude}
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card variant="mint" padding="lg">
            <h2 className="text-sm font-extrabold text-brand-navy">Why Verification?</h2>
            <ul className="mt-3 space-y-2.5 text-xs text-brand-navy">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-teal" />
                Build trust with surplus donors and restaurants
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-teal" />
                Unlock 15 km real-time match notifications &amp; claims
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-teal" />
                Become eligible for direct charitable money donations
              </li>
            </ul>
          </Card>
        </div>
      </div>

      {/* Bottom Sticky Action Bar */}
      <Card padding="md">
        <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <Button
            variant="outline"
            size="lg"
            leftIcon={<Save className="h-4 w-4" />}
            disabled={isLocked || savingDraft || submitting}
            onClick={() => void handleSave('draft')}
          >
            {savingDraft ? 'Saving Draft...' : 'Save as Draft'}
          </Button>

          <Button
            variant="primary"
            size="lg"
            rightIcon={<ArrowRight className="h-4 w-4" />}
            disabled={isLocked || submitting || savingDraft}
            onClick={() => void handleSave('pending')}
          >
            {submitting
              ? 'Submitting...'
              : org?.verification_status === 'rejected'
                ? 'Resubmit for Verification'
                : 'Submit for Verification'}
          </Button>
        </div>
      </Card>
    </div>
  );
};
