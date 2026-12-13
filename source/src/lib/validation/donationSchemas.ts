import { z } from 'zod';
import type { DonationCategory, DonationRequestRow, DonationRow } from '@/types/database';

export const FOOD_CATEGORIES: readonly DonationCategory[] = [
  'food',
  'bakery',
  'packaged_food',
] as const;

export const ALL_DONATION_CATEGORIES: readonly DonationCategory[] = [
  'food',
  'bakery',
  'packaged_food',
  'electronics',
  'clothes',
  'books',
  'stationery',
  'household',
  'other',
] as const;

export const CATEGORY_META: Record<
  DonationCategory,
  { label: string; units: string[]; isFood: boolean }
> = {
  food: { label: 'Food', units: ['Packets', 'Meals', 'Kg', 'Liters'], isFood: true },
  bakery: { label: 'Bakery Items', units: ['Loaves', 'Packets', 'Boxes', 'Pieces', 'Kg'], isFood: true },
  packaged_food: { label: 'Packaged Food', units: ['Packets', 'Boxes', 'Kg', 'Liters', 'Pieces'], isFood: true },
  electronics: { label: 'Electronics', units: ['Pieces', 'Sets', 'Boxes'], isFood: false },
  clothes: { label: 'Clothes', units: ['Pieces', 'Pairs', 'Sets', 'Bundles', 'Boxes'], isFood: false },
  books: { label: 'Books', units: ['Pieces', 'Sets', 'Boxes', 'Bundles'], isFood: false },
  stationery: { label: 'Stationery', units: ['Sets', 'Pieces', 'Boxes', 'Packets'], isFood: false },
  household: { label: 'Household', units: ['Pieces', 'Sets', 'Boxes'], isFood: false },
  other: { label: 'Other', units: ['Pieces', 'Sets', 'Boxes', 'Kg', 'Bundles'], isFood: false },
};

export function isFoodCategory(category: DonationCategory): boolean {
  return FOOD_CATEGORIES.includes(category);
}

export const MAX_DONATION_IMAGES = 5;
export const MAX_DONATION_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DONATION_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
]);

export function validateDonationMediaFile(
  file: File,
  kind: 'image' | 'video'
): string | null {
  if (kind === 'image') {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      return 'Photos must be JPG, PNG, or WEBP.';
    }
    if (file.size > MAX_DONATION_IMAGE_BYTES) {
      return 'Each photo must be 5 MB or smaller.';
    }
    return null;
  }

  if (!ALLOWED_VIDEO_MIME_TYPES.has(file.type)) {
    return 'Video must be MP4 or WEBM.';
  }
  if (file.size > MAX_DONATION_VIDEO_BYTES) {
    return 'Video must be 50 MB or smaller.';
  }
  return null;
}

export const foodDetailsSchema = z
  .object({
    preparation_datetime: z.string().min(1, 'Preparation date & time is required.'),
    collection_deadline: z.string().min(1, 'Collection deadline is required.'),
    packed_status: z.enum(['Packed', 'Unpacked']),
    storage_details: z.enum(['Room Temperature', 'Refrigerated', 'Hot / Insulated', 'Frozen']),
    food_type: z.enum(['Vegetarian', 'Vegan', 'Non-Vegetarian', 'Mixed']).optional().default('Vegetarian'),
    fssai_number: z.string().trim().max(20).optional().default(''),
    allergens: z.string().trim().max(120).optional().default(''),
  })
  .superRefine((val, ctx) => {
    const prep = new Date(val.preparation_datetime).getTime();
    const deadline = new Date(val.collection_deadline).getTime();
    if (Number.isNaN(prep)) {
      ctx.addIssue({ code: 'custom', path: ['preparation_datetime'], message: 'Invalid preparation time.' });
    } else if (prep > Date.now() + 5 * 60 * 1000) {
      ctx.addIssue({ code: 'custom', path: ['preparation_datetime'], message: 'Preparation time cannot be in the future.' });
    }
    if (Number.isNaN(deadline)) {
      ctx.addIssue({ code: 'custom', path: ['collection_deadline'], message: 'Invalid collection deadline.' });
    } else if (deadline <= Date.now()) {
      ctx.addIssue({ code: 'custom', path: ['collection_deadline'], message: 'Collection deadline must be in the future.' });
    } else if (!Number.isNaN(prep) && deadline <= prep) {
      ctx.addIssue({ code: 'custom', path: ['collection_deadline'], message: 'Collection deadline must be after preparation time.' });
    }
  });

export const bakeryDetailsSchema = z
  .object({
    baked_datetime: z.string().min(1, 'Baked date & time is required.'),
    collection_deadline: z.string().min(1, 'Use-by / collection deadline is required.'),
    packed_status: z.enum(['Packed', 'Unpacked']),
    storage_details: z.enum(['Room Temperature', 'Refrigerated', 'Airtight Container']),
    dietary_info: z.enum(['Veg / Eggless', 'Contains Egg']).optional().default('Veg / Eggless'),
    fssai_number: z.string().trim().max(20).optional().default(''),
  })
  .superRefine((val, ctx) => {
    const baked = new Date(val.baked_datetime).getTime();
    const deadline = new Date(val.collection_deadline).getTime();
    if (Number.isNaN(baked) || baked > Date.now() + 5 * 60 * 1000) {
      ctx.addIssue({ code: 'custom', path: ['baked_datetime'], message: 'Baked time must not be in the future.' });
    }
    if (Number.isNaN(deadline) || deadline <= Date.now()) {
      ctx.addIssue({ code: 'custom', path: ['collection_deadline'], message: 'Collection deadline must be in the future.' });
    } else if (!Number.isNaN(baked) && deadline <= baked) {
      ctx.addIssue({ code: 'custom', path: ['collection_deadline'], message: 'Deadline must be after baked time.' });
    }
  });

export const packagedFoodDetailsSchema = z
  .object({
    brand_name: z.string().trim().min(2, 'Brand name is required.').max(80),
    expiry_date: z.string().min(1, 'Package expiry date is required.'),
    collection_deadline: z.string().min(1, 'Collection deadline is required.'),
    seal_status: z.literal('Factory Sealed', {
      message: 'Only factory-sealed packaged food is permitted.',
    }),
    storage_details: z.enum(['Dry / Cool Place', 'Refrigerated', 'Frozen']),
    batch_or_fssai: z.string().trim().max(30).optional().default(''),
  })
  .superRefine((val, ctx) => {
    const exp = new Date(val.expiry_date).getTime();
    const deadline = new Date(val.collection_deadline).getTime();
    if (Number.isNaN(exp) || exp <= Date.now()) {
      ctx.addIssue({ code: 'custom', path: ['expiry_date'], message: 'Package expiry date must be in the future.' });
    }
    if (Number.isNaN(deadline) || deadline <= Date.now()) {
      ctx.addIssue({ code: 'custom', path: ['collection_deadline'], message: 'Collection deadline must be in the future.' });
    } else if (!Number.isNaN(exp) && deadline > exp) {
      ctx.addIssue({ code: 'custom', path: ['collection_deadline'], message: 'Collection deadline cannot exceed package expiry date.' });
    }
  });

export const electronicsDetailsSchema = z.object({
  brand_model: z.string().trim().min(2, 'Brand & model is required.').max(100),
  condition: z.enum(['Like New', 'Good', 'Fair / Working', 'Needs Minor Repair']),
  working_status: z.enum(['Fully Working', 'Partially Working']),
  accessories_included: z.string().trim().max(150).optional().default(''),
  condition_notes: z.string().trim().max(200).optional().default(''),
});

export const clothesDetailsSchema = z.object({
  clothing_type: z.enum([
    'Tops/Shirts',
    'Pants/Trousers',
    'Winter Wear',
    'Kids Wear',
    'Ethnic',
    'Footwear',
    'Uniforms',
    'Mixed',
  ]),
  size_range: z.enum(['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size', 'Kids (Age)', 'Assorted']),
  gender_target: z.enum(['Men', 'Women', 'Kids', 'Unisex']),
  condition: z.enum(['New with Tags', 'Gently Used', 'Clean & Wearable']),
  washed_sanitized: z.literal(true, {
    message: 'Confirm clothes are clean/sanitized before listing.',
  }),
});

export const booksDetailsSchema = z.object({
  book_genre_subject: z.enum([
    'Academic / Textbooks',
    'Competitive Exams',
    'Fiction',
    'Non-Fiction',
    "Children's Books",
    'Reference',
  ]),
  language: z.string().trim().min(2, 'Language is required.').max(40),
  condition: z.enum(['New', 'Good', 'Readable / Annotated']),
  education_level: z.string().trim().max(40).optional().default(''),
});

export const stationeryDetailsSchema = z.object({
  item_subtype: z.enum([
    'Notebooks',
    'Pens/Pencils',
    'Art Supplies',
    'Geometry/Calculators',
    'Backpacks',
    'Mixed Kit',
  ]),
  condition: z.enum(['Brand New', 'Unused Surplus', 'Gently Used']),
  suitable_for: z.string().trim().max(60).optional().default(''),
});

export const householdDetailsSchema = z.object({
  item_type: z.enum([
    'Furniture',
    'Kitchenware',
    'Bedding/Linens',
    'Appliances',
    'Cleaning/Storage',
    'Other',
  ]),
  condition: z.enum(['New', 'Good', 'Fair']),
  dimensions_or_weight: z.string().trim().max(80).optional().default(''),
});

export const otherDetailsSchema = z.object({
  item_type_label: z.string().trim().min(2, 'Specify item type.').max(80),
  condition: z.enum(['New', 'Good', 'Fair']),
  usage_notes: z.string().trim().max(160).optional().default(''),
});

export function validateCategoryDetails(
  category: DonationCategory,
  details: Record<string, unknown>
): { success: true; data: Record<string, unknown> } | { success: false; errors: Record<string, string> } {
  const schemaMap: Record<DonationCategory, z.ZodTypeAny> = {
    food: foodDetailsSchema,
    bakery: bakeryDetailsSchema,
    packaged_food: packagedFoodDetailsSchema,
    electronics: electronicsDetailsSchema,
    clothes: clothesDetailsSchema,
    books: booksDetailsSchema,
    stationery: stationeryDetailsSchema,
    household: householdDetailsSchema,
    other: otherDetailsSchema,
  };

  const parsed = schemaMap[category].safeParse(details);
  if (parsed.success) {
    return { success: true, data: parsed.data as Record<string, unknown> };
  }

  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? 'category_details');
    if (!errors[key]) errors[key] = issue.message;
  }
  return { success: false, errors };
}

export const donationPublishSchema = z
  .object({
    category: z.enum([
      'food',
      'bakery',
      'packaged_food',
      'electronics',
      'clothes',
      'books',
      'stationery',
      'household',
      'other',
    ]),
    title: z
      .string()
      .trim()
      .min(3, 'Item / Food name must be at least 3 characters.')
      .max(120, 'Name must be under 120 characters.'),
    quantity_total: z.coerce
      .number({ message: 'Enter a valid quantity.' })
      .positive('Quantity must be greater than zero.')
      .max(100000, 'Quantity is too large.'),
    quantity_unit: z.string().trim().min(1, 'Select a unit.'),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters.')
      .max(500, 'Description must be 500 characters or fewer.'),
    pricing_type: z.enum(['free', 'low_price']),
    price_amount: z.coerce.number().min(0, 'Price cannot be negative.'),
    pickup_address: z
      .string()
      .trim()
      .min(5, 'Full pickup address is required.')
      .max(200, 'Address must be 200 characters or fewer.'),
    pickup_city: z.string().trim().min(2, 'City is required.').max(80),
    pickup_pincode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9\-\s]{4,12}$/, 'Enter a valid pincode.'),
    pickup_lat: z.coerce
      .number({ message: 'Valid pickup latitude is required.' })
      .min(-90)
      .max(90),
    pickup_lng: z.coerce
      .number({ message: 'Valid pickup longitude is required.' })
      .min(-180)
      .max(180),
    contact_name: z.string().trim().min(2, 'Contact person name is required.').max(100),
    contact_phone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{7,20}$/, 'Enter a valid contact phone number.'),
    pickup_timings: z.string().trim().min(3, 'Available pickup timings are required.').max(120),
    collection_instructions: z.string().trim().max(200).optional().default(''),
    expires_at: z.string().min(1, 'Availability deadline is required.'),
    category_details: z.record(z.string(), z.unknown()),
  })
  .superRefine((val, ctx) => {
    // Food Always Free invariant
    if (isFoodCategory(val.category)) {
      if (val.pricing_type !== 'free' || val.price_amount > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['pricing_type'],
          message: 'Food, Bakery, and Packaged Food donations must ALWAYS be free.',
        });
      }
    } else if (val.pricing_type === 'low_price' && val.price_amount <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['price_amount'],
        message: 'Enter a low selling price greater than 0, or switch to Donate Free.',
      });
    }

    const expMs = new Date(val.expires_at).getTime();
    if (Number.isNaN(expMs) || expMs <= Date.now()) {
      ctx.addIssue({
        code: 'custom',
        path: ['expires_at'],
        message: 'Availability deadline must be in the future.',
      });
    }

    const catResult = validateCategoryDetails(val.category, val.category_details);
    if (!catResult.success) {
      for (const [k, msg] of Object.entries(catResult.errors)) {
        ctx.addIssue({
          code: 'custom',
          path: ['category_details', k],
          message: msg,
        });
      }
    }
  });

export type DonorDisplayStatus =
  | 'Draft'
  | 'Published'
  | 'Requested'
  | 'Accepted'
  | 'Ready for Pickup'
  | 'Collected'
  | 'Cancelled'
  | 'Expired';

export function deriveDonorDisplayStatus(
  donation: Pick<DonationRow, 'status' | 'expires_at' | 'quantity_remaining'>,
  requests: Array<Pick<DonationRequestRow, 'status'>>
): DonorDisplayStatus {
  if (donation.status === 'draft') return 'Draft';
  if (donation.status === 'cancelled' || donation.status === 'removed') return 'Cancelled';
  if (donation.status === 'completed') return 'Collected';
  if (
    donation.status === 'expired' ||
    (donation.status === 'active' && new Date(donation.expires_at).getTime() <= Date.now())
  ) {
    return 'Expired';
  }

  if (requests.some((r) => r.status === 'ready_for_pickup')) {
    return 'Ready for Pickup';
  }
  const hasAccepted = requests.some((r) => r.status === 'accepted');
  if (hasAccepted) {
    return donation.quantity_remaining === 0 || donation.status === 'reserved'
      ? 'Ready for Pickup'
      : 'Accepted';
  }
  if (donation.status === 'reserved') return 'Accepted';
  if (requests.some((r) => r.status === 'pending')) return 'Requested';
  if (requests.length > 0 && requests.every((r) => r.status === 'collected')) return 'Collected';

  return 'Published';
}
