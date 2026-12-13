import type { LucideIcon } from 'lucide-react';
import {
  Utensils,
  Croissant,
  Package,
  Laptop,
  Shirt,
  BookOpen,
  PencilRuler,
  Home,
  Shapes,
  FileCheck2,
  MapPin,
  QrCode,
  ShieldCheck,
  Lock,
  BadgeCheck,
  Clock,
  Wallet,
  HeartHandshake,
} from 'lucide-react';

export interface CategoryPreviewItem {
  id: string;
  name: string;
  description: string;
  pricingRule: 'Always Free' | 'Free or Low Price';
  isFoodCategory: boolean;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
}

export const DONATION_CATEGORIES: CategoryPreviewItem[] = [
  {
    id: 'food',
    name: 'Food',
    description: 'Freshly prepared surplus meals, event catering, and cooked food.',
    pricingRule: 'Always Free',
    isFoodCategory: true,
    icon: Utensils,
    iconBg: 'bg-[#EBF5FF]',
    iconColor: 'text-[#0277BD]',
  },
  {
    id: 'bakery',
    name: 'Bakery Items',
    description: 'Fresh bread, pastries, buns, and surplus daily baked goods.',
    pricingRule: 'Always Free',
    isFoodCategory: true,
    icon: Croissant,
    iconBg: 'bg-[#FFF3E6]',
    iconColor: 'text-[#D97706]',
  },
  {
    id: 'packaged_food',
    name: 'Packaged Food',
    description: 'Factory-sealed pantry staples, grains, and beverages within expiry.',
    pricingRule: 'Always Free',
    isFoodCategory: true,
    icon: Package,
    iconBg: 'bg-[#E6F7F4]',
    iconColor: 'text-[#00A88F]',
  },
  {
    id: 'electronics',
    name: 'Electronics',
    description: 'Working laptops, phones, study tablets, and small appliances.',
    pricingRule: 'Free or Low Price',
    isFoodCategory: false,
    icon: Laptop,
    iconBg: 'bg-[#EBF5FF]',
    iconColor: 'text-[#0070C9]',
  },
  {
    id: 'clothes',
    name: 'Clothes',
    description: 'Clean winter wear, school uniforms, and everyday garments.',
    pricingRule: 'Free or Low Price',
    isFoodCategory: false,
    icon: Shirt,
    iconBg: 'bg-[#E6F7F4]',
    iconColor: 'text-[#00A88F]',
  },
  {
    id: 'books',
    name: 'Books',
    description: 'Textbooks, competitive exam guides, storybooks, and references.',
    pricingRule: 'Free or Low Price',
    isFoodCategory: false,
    icon: BookOpen,
    iconBg: 'bg-[#EEF2FF]',
    iconColor: 'text-[#3B5BDB]',
  },
  {
    id: 'stationery',
    name: 'Stationery',
    description: 'Notebooks, pens, school bags, art kits, and study supplies.',
    pricingRule: 'Free or Low Price',
    isFoodCategory: false,
    icon: PencilRuler,
    iconBg: 'bg-[#FEF3C7]',
    iconColor: 'text-[#B45309]',
  },
  {
    id: 'household',
    name: 'Household',
    description: 'Kitchenware, bedding, storage boxes, and home essentials.',
    pricingRule: 'Free or Low Price',
    isFoodCategory: false,
    icon: Home,
    iconBg: 'bg-[#E0F2FE]',
    iconColor: 'text-[#0277BD]',
  },
  {
    id: 'other',
    name: 'Other',
    description: 'Mobility aids, community tools, and other useful surplus items.',
    pricingRule: 'Free or Low Price',
    isFoodCategory: false,
    icon: Shapes,
    iconBg: 'bg-[#F1F5F9]',
    iconColor: 'text-[#0F2942]',
  },
];

export interface HowItWorksStep {
  step: string;
  title: string;
  description: string;
  badge: string;
  icon: LucideIcon;
}

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    step: '01',
    title: 'List Surplus in Minutes',
    description:
      'Choose from 9 guided categories, attach photos or video, set pickup timings, and publish—with food always marked free.',
    badge: 'Dynamic Forms',
    icon: FileCheck2,
  },
  {
    step: '02',
    title: '15 km Verified Org Matching',
    description:
      'Surplusly automatically alerts all verified NGOs, shelters, and community kitchens within a 15 km radius.',
    badge: 'Geolocation',
    icon: MapPin,
  },
  {
    step: '03',
    title: 'Reserve & Accept Requests',
    description:
      'Organizations request full or partial quantities. Exact pickup address and contact phone stay private until accepted.',
    badge: 'Privacy Protected',
    icon: Lock,
  },
  {
    step: '04',
    title: 'One-Time QR Handover',
    description:
      'Scan the single-use pickup QR code to confirm collection, update trust scores, and release non-food escrow funds.',
    badge: 'Verified Pickup',
    icon: QrCode,
  },
];

export const DONOR_BENEFITS = [
  {
    title: 'Zero-Waste Food Redistribution',
    description:
      'Share cooked meals, bakery items, and sealed groceries quickly before expiry with automated countdown tracking.',
    icon: Clock,
  },
  {
    title: 'Free or Low-Price Non-Food Options',
    description:
      'Donate non-food items freely or recover modest value via a dedicated Non-Food Sales Wallet separate from charity funds.',
    icon: Wallet,
  },
  {
    title: 'Protected Contact Details',
    description:
      'Your exact pickup address and phone number remain masked on public feeds and unlock only after you accept a request.',
    icon: Lock,
  },
  {
    title: 'Verified Impact Certificates',
    description:
      'Earn trust scores and downloadable impact records backed by real QR-verified collections.',
    icon: BadgeCheck,
  },
];

export const RECEIVER_BENEFITS = [
  {
    title: 'Instant 15 km Match Alerts',
    description:
      'Verified organizations receive real-time notifications whenever nearby surplus food or supplies are published.',
    icon: MapPin,
  },
  {
    title: 'Guaranteed Free Food Access',
    description:
      'Food, bakery, and packaged food listings are strictly enforced as 100% free at UI, validation, and database levels.',
    icon: HeartHandshake,
  },
  {
    title: 'Partial Quantity Reservations',
    description:
      'Request only what your shelter or community can distribute, with atomic quantity tracking preventing double claims.',
    icon: ShieldCheck,
  },
  {
    title: 'Direct Charitable Support',
    description:
      'Once document-verified, organizations become eligible to receive direct charitable money donations with clear receipts.',
    icon: BadgeCheck,
  },
];

export const TRUST_GUARANTEES = [
  {
    title: 'Manual Organization Document Verification',
    description:
      'Government registration certificates, authorization IDs, and FSSAI documents are stored privately and reviewed by Admins.',
    icon: FileCheck2,
  },
  {
    title: 'PII Masking Until Acceptance',
    description:
      'Exact street addresses and contact numbers are never exposed on public listings—only city, distance, and category safety info.',
    icon: Lock,
  },
  {
    title: 'One-Time QR Collection Confirmation',
    description:
      'Single-use cryptographic pickup tokens ensure physical handovers are authentic and prevent duplicate claims.',
    icon: QrCode,
  },
  {
    title: 'Separate Financial Ledgers',
    description:
      'Non-food low-price sales escrow and charitable money donations are isolated in strictly separate accounting tables.',
    icon: ShieldCheck,
  },
];
