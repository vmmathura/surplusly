import { z } from 'zod';

export function buildDonationRequestSchema(maxQuantity: number) {
  return z.object({
    requested_quantity: z.coerce
      .number({ message: 'Enter a valid quantity.' })
      .positive('Requested quantity must be greater than zero.')
      .max(
        maxQuantity,
        `Requested quantity cannot exceed available quantity (${maxQuantity}).`
      ),
    beneficiary_count: z.coerce
      .number({ message: 'Enter beneficiary count.' })
      .int('Beneficiary count must be a whole number.')
      .min(1, 'At least 1 beneficiary is required.')
      .max(100000, 'Beneficiary count is too large.'),
    purpose: z
      .string()
      .trim()
      .min(3, 'Describe the distribution purpose (min 3 characters).')
      .max(150, 'Purpose must be under 150 characters.'),
    preferred_pickup_time: z
      .string()
      .trim()
      .min(3, 'Specify your preferred pickup time slot.')
      .max(100, 'Pickup slot must be under 100 characters.'),
    note: z
      .string()
      .trim()
      .max(300, 'Message must be 300 characters or fewer.')
      .optional()
      .default(''),
  });
}

export const rejectRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Provide a clear rejection reason (min 3 characters).')
    .max(300, 'Rejection reason must be under 300 characters.'),
});

export type DonationRequestFormValues = z.infer<ReturnType<typeof buildDonationRequestSchema>>;
