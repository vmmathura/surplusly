import { z } from 'zod';
import { ORGANIZATION_TYPES } from './organizationSchemas';

export const ACCOUNT_SIGNUP_TYPES = [
  'donor',
  'individual_receiver',
  'organization_receiver',
  'both',
] as const;

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name must be under 100 characters.'),
    email: z.string().trim().email('Please enter a valid email address.'),
    role: z.enum(['donor', 'receiver'], {
      message: 'Please select Donor or Receiver.',
    }),
    accountType: z.enum(ACCOUNT_SIGNUP_TYPES).optional(),
    enableDualRole: z.boolean().optional(),
    organizationName: z.string().trim().max(150).optional(),
    organizationType: z.enum(ORGANIZATION_TYPES).optional(),
    registrationNumber: z.string().trim().max(80).optional(),
    authorizedPerson: z.string().trim().max(120).optional(),
    officialEmail: z.string().trim().max(120).optional(),
    orgPhone: z.string().trim().max(20).optional(),
    orgAddress: z.string().trim().max(250).optional(),
    orgCity: z.string().trim().max(80).optional(),
    orgState: z.string().trim().max(80).optional(),
    orgPincode: z.string().trim().max(10).optional(),
    orgDescription: z.string().trim().max(500).optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }

    if (data.accountType === 'organization_receiver') {
      if (!data.organizationName || data.organizationName.length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['organizationName'],
          message: 'Organization name must be at least 3 characters.',
        });
      }
      if (!data.organizationType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['organizationType'],
          message: 'Please select an organization type.',
        });
      }
      if (!data.authorizedPerson || data.authorizedPerson.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['authorizedPerson'],
          message: 'Authorized contact person name is required.',
        });
      }
      if (!data.officialEmail || !z.string().email().safeParse(data.officialEmail).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['officialEmail'],
          message: 'Enter a valid official organization email.',
        });
      }
      if (!data.orgPhone || !/^[+\d\s()-]{7,20}$/.test(data.orgPhone)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['orgPhone'],
          message: 'Enter a valid organization phone number.',
        });
      }
      if (!data.orgAddress || data.orgAddress.length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['orgAddress'],
          message: 'Enter the full organization address (at least 10 characters).',
        });
      }
      if (!data.orgCity || data.orgCity.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['orgCity'],
          message: 'City is required for geolocation matching.',
        });
      }
      if (!data.orgPincode || !/^\d{5,10}$/.test(data.orgPincode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['orgPincode'],
          message: 'Enter a valid 5–10 digit pincode / ZIP.',
        });
      }
      if (!data.orgDescription || data.orgDescription.length < 20) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['orgDescription'],
          message: 'Describe your organization (at least 20 characters).',
        });
      }
    }
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const profileUpdateSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name must be under 100 characters.'),
  phone: z
    .string()
    .trim()
    .max(20, 'Phone number is too long.')
    .refine(
      (val) => val === '' || /^[+\d\s()-]{7,20}$/.test(val),
      'Enter a valid phone number.'
    ),
  default_city: z.string().trim().max(80, 'City name must be under 80 characters.'),
  bio: z.string().trim().max(300, 'Bio must be 300 characters or fewer.'),
  discovery_radius_km: z.coerce
    .number()
    .int()
    .min(1, 'Minimum radius is 1 km.')
    .max(100, 'Maximum radius is 100 km.'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
