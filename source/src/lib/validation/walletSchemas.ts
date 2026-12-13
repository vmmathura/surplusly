import { z } from 'zod';
import { isFoodCategory } from '@/lib/validation/donationSchemas';
import type { DonationCategory, DonationRow } from '@/types/database';

export const MIN_WITHDRAWAL_INR = 100;

export function isEligibleNonFoodPayment(
  category: DonationCategory,
  pricingType: DonationRow['pricing_type'],
  priceAmount: number,
): boolean {
  return !isFoodCategory(category) && pricingType === 'low_price' && priceAmount > 0;
}

export function maskUpiId(upiId: string): string {
  const clean = upiId.trim();
  const [handle, bank] = clean.split('@');
  if (!handle || !bank) return '***';
  return `${handle.slice(0, 2)}***@${bank}`;
}

export function maskAccountNumber(accountNumber: string, bankName: string): string {
  const digits = accountNumber.replace(/\D/g, '');
  const last4 = digits.slice(-4) || '0000';
  return `XXXX${last4} · ${bankName.trim()}`;
}

/**
 * Pure HMAC-SHA256 verification helper mirroring `payment-webhook` Edge Function logic.
 */
export async function verifyWebhookSignatureHmac(
  secret: string,
  rawBody: string,
  providedHex: string,
): Promise<boolean> {
  const normalizedSig = providedHex.trim().toLowerCase();
  if (!secret || !normalizedSig) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody));
  const expectedHex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (expectedHex.length !== normalizedSig.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expectedHex.length; i++) {
    mismatch |= expectedHex.charCodeAt(i) ^ normalizedSig.charCodeAt(i);
  }
  return mismatch === 0;
}

export function buildWithdrawalSchema(availableBalance: number) {
  return z
    .object({
      amount: z.coerce
        .number()
        .min(MIN_WITHDRAWAL_INR, `Minimum withdrawal amount is ₹${MIN_WITHDRAWAL_INR}.`)
        .max(availableBalance, `Withdrawal cannot exceed available balance (₹${availableBalance.toFixed(2)}).`),
      method_type: z.enum(['upi', 'bank_transfer']),
      upi_id: z.string().trim().optional().default(''),
      account_holder: z.string().trim().optional().default(''),
      account_number: z.string().trim().optional().default(''),
      ifsc_code: z.string().trim().optional().default(''),
      bank_name: z.string().trim().optional().default(''),
    })
    .superRefine((data, ctx) => {
      if (data.method_type === 'upi') {
        if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(data.upi_id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['upi_id'],
            message: 'Enter a valid UPI ID (e.g. name@okaxis).',
          });
        }
      } else {
        if (data.account_holder.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['account_holder'],
            message: 'Account holder name is required.',
          });
        }
        const digits = data.account_number.replace(/\D/g, '');
        if (digits.length < 8 || digits.length > 20) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['account_number'],
            message: 'Enter a valid 8–20 digit bank account number.',
          });
        }
        if (!/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(data.ifsc_code)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['ifsc_code'],
            message: 'Enter a valid 11-character IFSC code (e.g. HDFC0001234).',
          });
        }
        if (data.bank_name.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['bank_name'],
            message: 'Bank name is required.',
          });
        }
      }
    });
}

export const charityContributionSchema = z.object({
  organization_id: z.string().min(1, 'Please select a verified organization.'),
  amount: z.coerce
    .number()
    .min(10, 'Minimum contribution is ₹10.')
    .max(500000, 'Maximum single contribution is ₹5,00,000.'),
  message: z.string().trim().max(300, 'Message cannot exceed 300 characters.').optional().default(''),
});

export const adminWithdrawalDecisionSchema = z
  .object({
    decision: z.enum(['processing', 'completed', 'rejected', 'failed']),
    reference_number: z.string().trim().optional().default(''),
    reason: z.string().trim().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'completed' && data.reference_number.length < 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reference_number'],
        message: 'Bank/UPI transfer reference or UTR number is required before marking completed.',
      });
    }
    if ((data.decision === 'rejected' || data.decision === 'failed') && data.reason.length < 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Please provide a clear reason for rejecting or marking the withdrawal failed.',
      });
    }
  });
