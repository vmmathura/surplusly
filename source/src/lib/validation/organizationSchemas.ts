import { z } from 'zod';

export const ORGANIZATION_TYPES = [
  'NGO',
  'Shelter Home',
  'Orphanage',
  'Old Age Home',
  'Community Kitchen',
  'Educational Trust',
  'Religious Charity',
  'Charity',
  'Ashram',
  'Other',
] as const;

export const MAX_KYC_DOC_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ORG_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

export const ALLOWED_KYC_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

export const ALLOWED_LOGO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const organizationSubmitSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Organization name must be at least 3 characters.')
    .max(150, 'Organization name must be under 150 characters.'),
  org_type: z.enum(ORGANIZATION_TYPES, {
    message: 'Select a valid organization type.',
  }),
  registration_number: z
    .string()
    .trim()
    .min(3, 'Government registration number is required.')
    .max(80, 'Registration number must be under 80 characters.'),
  year_established: z
    .union([
      z.literal(''),
      z.coerce
        .number()
        .int('Enter a valid year.')
        .min(1800, 'Year must be 1800 or later.')
        .max(new Date().getFullYear(), 'Year cannot be in the future.'),
    ])
    .optional(),
  about: z
    .string()
    .trim()
    .max(500, 'About section must be 500 characters or fewer.')
    .optional()
    .default(''),
  authorized_person: z
    .string()
    .trim()
    .min(2, 'Authorized person name is required.')
    .max(100, 'Authorized person name must be under 100 characters.'),
  official_email: z
    .string()
    .trim()
    .email('Enter a valid official email address.'),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{7,20}$/, 'Enter a valid mobile number.'),
  address: z
    .string()
    .trim()
    .min(6, 'Full address is required.')
    .max(300, 'Address must be under 300 characters.'),
  pincode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9\-\s]{4,12}$/, 'Enter a valid pincode / postal code.'),
  latitude: z.coerce
    .number({ message: 'Valid latitude is required for 15 km matching.' })
    .min(-90, 'Latitude must be between -90 and 90.')
    .max(90, 'Latitude must be between -90 and 90.'),
  longitude: z.coerce
    .number({ message: 'Valid longitude is required for 15 km matching.' })
    .min(-180, 'Longitude must be between -180 and 180.')
    .max(180, 'Longitude must be between -180 and 180.'),
});

export type OrganizationFormValues = z.infer<typeof organizationSubmitSchema>;

export function validateOrgDocumentFile(
  file: File,
  kind: 'kyc' | 'logo'
): string | null {
  if (kind === 'logo') {
    if (!ALLOWED_LOGO_MIME_TYPES.has(file.type)) {
      return 'Organization logo must be PNG, JPG, or WEBP.';
    }
    if (file.size > MAX_ORG_LOGO_BYTES) {
      return 'Organization logo must be 2 MB or smaller.';
    }
    return null;
  }

  if (!ALLOWED_KYC_MIME_TYPES.has(file.type)) {
    return 'Verification documents must be PDF, JPG, or PNG.';
  }
  if (file.size > MAX_KYC_DOC_BYTES) {
    return 'Verification document must be 5 MB or smaller.';
  }
  return null;
}

export function getOrgStatusPresentation(status?: string | null): {
  label: string;
  badgeVariant: 'mint' | 'blue' | 'amber' | 'red' | 'neutral';
  description: string;
} {
  switch (status) {
    case 'approved':
      return {
        label: 'Verified',
        badgeVariant: 'mint',
        description:
          'Your organization is verified. Restricted donation claims, 15 km alerts, and charitable donations are unlocked.',
      };
    case 'under_review':
      return {
        label: 'Under Review',
        badgeVariant: 'blue',
        description:
          'An administrator is actively reviewing your registration details and uploaded documents.',
      };
    case 'pending':
      return {
        label: 'Pending',
        badgeVariant: 'amber',
        description:
          'Your application is queued for manual Admin review. Typical review time is 1–2 working days.',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        badgeVariant: 'red',
        description:
          'Your verification requires corrections. Review the reason below, update your details or documents, and resubmit.',
      };
    case 'draft':
      return {
        label: 'Draft',
        badgeVariant: 'neutral',
        description:
          'Saved as a draft. Complete required fields and upload Government Registration Certificate and Authorization Proof to submit.',
      };
    default:
      return {
        label: 'Not Submitted',
        badgeVariant: 'neutral',
        description:
          'Complete organization registration and upload verification documents to submit for manual Admin approval.',
      };
  }
}
