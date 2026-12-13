import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Gift,
  HeartHandshake,
  ImagePlus,
  Loader2,
  MapPin,
  Save,
  ShieldCheck,
  Tag,
  Trash2,
  Video,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { CategorySpecificFields } from '@/components/donations/CategorySpecificFields';
import { useAuth } from '@/contexts/AuthContext';
import {
  deleteDonationMediaFile,
  fetchDonationById,
  getDonationMediaUrl,
  publishDonationListing,
  saveDonationRecord,
  uploadDonationMediaFile,
} from '@/lib/donationService';
import {
  ALL_DONATION_CATEGORIES,
  CATEGORY_META,
  MAX_DONATION_IMAGES,
  donationPublishSchema,
  isFoodCategory,
  validateDonationMediaFile,
} from '@/lib/validation/donationSchemas';
import type { DonationCategory, DonationMediaRow } from '@/types/database';

function defaultCategoryDetails(category: DonationCategory): Record<string, unknown> {
  switch (category) {
    case 'food':
      return { packed_status: 'Packed', storage_details: 'Room Temperature', food_type: 'Vegetarian' };
    case 'bakery':
      return { packed_status: 'Packed', storage_details: 'Room Temperature', dietary_info: 'Veg / Eggless' };
    case 'packaged_food':
      return { seal_status: 'Factory Sealed', storage_details: 'Dry / Cool Place' };
    case 'electronics':
      return { condition: 'Good', working_status: 'Fully Working' };
    case 'clothes':
      return { clothing_type: 'Winter Wear', size_range: 'Assorted', gender_target: 'Unisex', condition: 'Clean & Wearable', washed_sanitized: false };
    case 'books':
      return { book_genre_subject: 'Academic / Textbooks', language: 'English', condition: 'Good' };
    case 'stationery':
      return { item_subtype: 'Notebooks', condition: 'Unused Surplus' };
    case 'household':
      return { item_type: 'Kitchenware', condition: 'Good' };
    default:
      return { condition: 'Good' };
  }
}

function toDatetimeLocal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const CreateDonationPage: React.FC = () => {
  const { id: editId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [donationId, setDonationId] = useState<string | null>(editId ?? null);
  const [loadingExisting, setLoadingExisting] = useState(Boolean(editId));

  const [category, setCategory] = useState<DonationCategory>('food');
  const [title, setTitle] = useState('');
  const [quantityTotal, setQuantityTotal] = useState('');
  const [quantityUnit, setQuantityUnit] = useState('Packets');
  const [description, setDescription] = useState('');
  const [pricingType, setPricingType] = useState<'free' | 'low_price'>('free');
  const [priceAmount, setPriceAmount] = useState('0');
  const [categoryDetails, setCategoryDetails] = useState<Record<string, unknown>>(() =>
    defaultCategoryDetails('food')
  );

  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupCity, setPickupCity] = useState('');
  const [pickupPincode, setPickupPincode] = useState('');
  const [pickupLat, setPickupLat] = useState('');
  const [pickupLng, setPickupLng] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [pickupTimings, setPickupTimings] = useState('');
  const [collectionInstructions, setCollectionInstructions] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  const [media, setMedia] = useState<DonationMediaRow[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [locating, setLocating] = useState(false);

  const foodLocked = isFoodCategory(category);
  const imageMedia = useMemo(() => media.filter((m) => m.media_type === 'image'), [media]);
  const videoMedia = useMemo(() => media.find((m) => m.media_type === 'video') ?? null, [media]);

  useEffect(() => {
    if (!editId) {
      if (profile) {
        setPickupCity((prev) => prev || profile.default_city || '');
        setPickupLat((prev) => prev || (profile.default_lat != null ? String(profile.default_lat) : ''));
        setPickupLng((prev) => prev || (profile.default_lng != null ? String(profile.default_lng) : ''));
        setContactName((prev) => prev || profile.full_name || '');
        setContactPhone((prev) => prev || profile.phone || '');
      }
      return;
    }

    setLoadingExisting(true);
    fetchDonationById(editId)
      .then(({ donation, media: loadedMedia }) => {
        setDonationId(donation.id);
        setCategory(donation.category);
        setTitle(donation.title);
        setQuantityTotal(String(donation.quantity_total));
        setQuantityUnit(donation.quantity_unit);
        setDescription(donation.description);
        setPricingType(isFoodCategory(donation.category) ? 'free' : donation.pricing_type);
        setPriceAmount(isFoodCategory(donation.category) ? '0' : String(donation.price_amount));
        setCategoryDetails(donation.category_details ?? {});
        setPickupAddress(donation.pickup_address);
        setPickupCity(donation.pickup_city);
        setPickupPincode(donation.pickup_pincode);
        setPickupLat(String(donation.pickup_lat));
        setPickupLng(String(donation.pickup_lng));
        setContactName(donation.contact_name);
        setContactPhone(donation.contact_phone);
        setPickupTimings(donation.pickup_timings);
        setCollectionInstructions(donation.collection_instructions ?? '');
        setExpiresAt(toDatetimeLocal(donation.expires_at));
        setMedia(loadedMedia);
      })
      .catch((err) => {
        setStatusMsg({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to load donation draft.',
        });
      })
      .finally(() => setLoadingExisting(false));
  }, [editId, profile]);

  const handleCategoryChange = (nextCategory: DonationCategory) => {
    setCategory(nextCategory);
    setQuantityUnit(CATEGORY_META[nextCategory].units[0] ?? 'Pieces');
    setCategoryDetails(defaultCategoryDetails(nextCategory));
    if (isFoodCategory(nextCategory)) {
      setPricingType('free');
      setPriceAmount('0');
    }
  };

  const handleCategoryDetailChange = useCallback((key: string, value: unknown) => {
    setCategoryDetails((prev) => ({ ...prev, [key]: value }));
    if (key === 'collection_deadline' && typeof value === 'string' && value) {
      setExpiresAt(value);
    }
  }, []);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setStatusMsg({
        type: 'error',
        text: 'Geolocation unavailable. Enter pickup latitude & longitude manually.',
      });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickupLat(pos.coords.latitude.toFixed(6));
        setPickupLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setLocating(false);
        setStatusMsg({
          type: 'error',
          text: 'Could not read device location. Enter coordinates manually.',
        });
      }
    );
  };

  const buildPayload = () => {
    const defaultDeadline = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const resolvedExpires =
      expiresAt ||
      (typeof categoryDetails.collection_deadline === 'string' && categoryDetails.collection_deadline
        ? categoryDetails.collection_deadline
        : defaultDeadline);

    return {
      category,
      title: title.trim() || 'Untitled Draft',
      description: description.trim() || 'Draft description pending',
      quantity_total: Number(quantityTotal) > 0 ? Number(quantityTotal) : 1,
      quantity_unit: quantityUnit,
      pricing_type: (foodLocked ? 'free' : pricingType) as 'free' | 'low_price',
      price_amount: foodLocked ? 0 : pricingType === 'free' ? 0 : Number(priceAmount) || 0,
      category_details: categoryDetails,
      pickup_address: pickupAddress.trim() || 'Draft address pending',
      pickup_city: pickupCity.trim() || profile?.default_city || 'Coimbatore',
      pickup_pincode: pickupPincode.trim() || '641001',
      pickup_lat: pickupLat !== '' && !Number.isNaN(Number(pickupLat)) ? Number(pickupLat) : 11.0168,
      pickup_lng: pickupLng !== '' && !Number.isNaN(Number(pickupLng)) ? Number(pickupLng) : 76.9558,
      contact_name: contactName.trim() || profile?.full_name || 'Donor',
      contact_phone: contactPhone.trim() || profile?.phone || '+91 00000 00000',
      pickup_timings: pickupTimings.trim() || 'Flexible',
      collection_instructions: collectionInstructions.trim(),
      expires_at: resolvedExpires,
    };
  };

  const ensureDraftId = async (): Promise<string> => {
    if (donationId) return donationId;
    if (!user) throw new Error('Authentication required.');
    const saved = await saveDonationRecord({
      donorId: user.id,
      payload: buildPayload(),
    });
    setDonationId(saved.id);
    return saved.id;
  };

  const handleMediaSelect = async (files: FileList | null, kind: 'image' | 'video') => {
    if (!files || !user) return;
    setStatusMsg(null);

    if (kind === 'image' && imageMedia.length + files.length > MAX_DONATION_IMAGES) {
      setStatusMsg({
        type: 'error',
        text: `Maximum ${MAX_DONATION_IMAGES} photos allowed per donation.`,
      });
      return;
    }

    if (kind === 'video' && videoMedia) {
      setStatusMsg({ type: 'error', text: 'Remove the existing video before uploading another.' });
      return;
    }

    const fileArray = Array.from(files);
    for (const f of fileArray) {
      const err = validateDonationMediaFile(f, kind);
      if (err) {
        setStatusMsg({ type: 'error', text: err });
        return;
      }
    }

    try {
      setUploadProgress(10);
      const activeId = await ensureDraftId();
      for (let i = 0; i < fileArray.length; i++) {
        const uploaded = await uploadDonationMediaFile({
          donorId: user.id,
          donationId: activeId,
          mediaType: kind,
          file: fileArray[i],
          sortOrder: kind === 'image' ? imageMedia.length + i : 99,
          onProgress: (pct) => setUploadProgress(pct),
        });
        setMedia((prev) => [...prev, uploaded]);
      }
      setUploadProgress(null);
      setStatusMsg({ type: 'success', text: 'Media uploaded to donation-media bucket.' });
    } catch (err) {
      setUploadProgress(null);
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Media upload failed.',
      });
    }
  };

  const handleRemoveMedia = async (item: DonationMediaRow) => {
    setStatusMsg(null);
    try {
      await deleteDonationMediaFile(item);
      setMedia((prev) => prev.filter((m) => m.id !== item.id));
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not remove media file.',
      });
    }
  };

  const handleSaveDraft = async () => {
    if (!user) return;
    setStatusMsg(null);
    if (title.trim().length < 2) {
      setFieldErrors({ title: 'Enter an Item / Food Name before saving a draft.' });
      return;
    }
    setFieldErrors({});
    setSavingDraft(true);
    try {
      const saved = await saveDonationRecord({
        donorId: user.id,
        existingId: donationId,
        payload: buildPayload(),
      });
      setDonationId(saved.id);
      setStatusMsg({
        type: 'success',
        text: 'Draft saved cleanly. You can return anytime from My Donations.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save draft.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    if (!user) return;
    setStatusMsg(null);

    const effectiveExpires =
      expiresAt ||
      (typeof categoryDetails.collection_deadline === 'string'
        ? categoryDetails.collection_deadline
        : '');

    const parsed = donationPublishSchema.safeParse({
      category,
      title,
      quantity_total: quantityTotal,
      quantity_unit: quantityUnit,
      description,
      pricing_type: foodLocked ? 'free' : pricingType,
      price_amount: foodLocked ? 0 : pricingType === 'free' ? 0 : priceAmount,
      pickup_address: pickupAddress,
      pickup_city: pickupCity,
      pickup_pincode: pickupPincode,
      pickup_lat: pickupLat,
      pickup_lng: pickupLng,
      contact_name: contactName,
      contact_phone: contactPhone,
      pickup_timings: pickupTimings,
      collection_instructions: collectionInstructions,
      expires_at: effectiveExpires,
      category_details: categoryDetails,
    });

    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.length > 1 ? String(issue.path[1]) : String(issue.path[0]);
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      setStatusMsg({
        type: 'error',
        text: 'Please complete all required fields and fix validation errors before publishing.',
      });
      return;
    }

    setFieldErrors({});
    setPublishing(true);
    try {
      const saved = await saveDonationRecord({
        donorId: user.id,
        existingId: donationId,
        payload: parsed.data,
      });
      setDonationId(saved.id);
      await publishDonationListing(saved.id);
      navigate('/donations', {
        replace: true,
        state: { publishedTitle: saved.title },
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to publish donation.',
      });
    } finally {
      setPublishing(false);
    }
  };

  if (loadingExisting) {
    return (
      <Card padding="lg">
        <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
          <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
          Loading saved donation draft...
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner + 4-Step Stepper (Reference #4) */}
      <Card variant="mint" padding="lg">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-teal text-white shadow-sm">
            <Gift className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-brand-navy">
              {editId ? 'Edit Donation Listing' : 'Create a Donation'}
            </h1>
            <p className="mt-1 text-sm text-muted">
              Share what you no longer need. Verified organizations within 15 km are matched
              automatically.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              { num: 1, label: 'Basic Details' },
              { num: 2, label: 'Category Specific' },
              { num: 3, label: 'Collection Details' },
              { num: 4, label: 'Preview & Publish' },
            ] as const
          ).map((item) => (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold transition-colors ${
                step === item.num
                  ? 'border-brand-cerulean bg-brand-cerulean text-white shadow-sm'
                  : 'border-border-subtle bg-white text-brand-navy hover:bg-brand-blue-soft/60'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${
                  step === item.num ? 'bg-white text-brand-cerulean' : 'bg-brand-blue-soft text-brand-blue'
                }`}
              >
                {item.num}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </Card>

      {statusMsg && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs font-medium ${
            statusMsg.type === 'success'
              ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Workspace + Right Trust & Pricing Sidebar */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          {/* STEP 1: Basic Details & Media */}
          {step === 1 && (
            <Card padding="lg" className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-brand-navy">
                  1. Basic Donation Details
                </h2>
                <Badge variant={foodLocked ? 'mint' : 'blue'}>
                  {foodLocked ? 'Food Always Free' : 'Free or Low Price'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="donation-category"
                    className="mb-1.5 block text-xs font-semibold text-brand-navy"
                  >
                    Select Category *
                  </label>
                  <select
                    id="donation-category"
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as DonationCategory)}
                    className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15"
                  >
                    {ALL_DONATION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  label="Item / Food Name *"
                  placeholder="e.g. Fresh Meals - 50 Packets"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  error={fieldErrors.title}
                />

                <Input
                  label="Quantity *"
                  type="number"
                  min={0.1}
                  step="any"
                  placeholder="e.g. 25"
                  value={quantityTotal}
                  onChange={(e) => setQuantityTotal(e.target.value)}
                  error={fieldErrors.quantity_total}
                />

                <div>
                  <label
                    htmlFor="quantity-unit"
                    className="mb-1.5 block text-xs font-semibold text-brand-navy"
                  >
                    Unit *
                  </label>
                  <select
                    id="quantity-unit"
                    value={quantityUnit}
                    onChange={(e) => setQuantityUnit(e.target.value)}
                    className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15"
                  >
                    {CATEGORY_META[category].units.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="donation-desc"
                    className="block text-xs font-semibold text-brand-navy"
                  >
                    Description *
                  </label>
                  <span className="text-[11px] text-muted">{description.length}/500</span>
                </div>
                <textarea
                  id="donation-desc"
                  rows={3}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add quality, freshness, quantity breakdown, or packaging notes..."
                  className="w-full rounded-xl border border-border-subtle bg-white p-3 text-sm text-brand-navy placeholder:text-muted/75 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15"
                />
                {fieldErrors.description && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.description}</p>
                )}
              </div>

              {/* Media Upload Grid */}
              <div className="space-y-3 border-t border-border-subtle pt-4">
                <p className="text-xs font-bold text-brand-navy">Upload Photos &amp; Video</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-brand-blue/40 bg-surface-subtle p-5 text-center hover:bg-brand-blue-soft/40">
                    <ImagePlus className="h-6 w-6 text-brand-blue" />
                    <span className="mt-2 text-xs font-bold text-brand-navy">
                      Browse Photos ({imageMedia.length}/{MAX_DONATION_IMAGES})
                    </span>
                    <span className="mt-0.5 text-[11px] text-muted">
                      JPG, PNG, WEBP · Max 5MB each
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="sr-only"
                      onChange={(e) => {
                        void handleMediaSelect(e.target.files, 'image');
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border-subtle bg-surface-subtle p-5 text-center hover:bg-brand-mint-soft/40">
                    <Video className="h-6 w-6 text-brand-teal" />
                    <span className="mt-2 text-xs font-bold text-brand-navy">
                      Upload Video (Optional)
                    </span>
                    <span className="mt-0.5 text-[11px] text-muted">MP4 or WEBM · Max 50MB</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      className="sr-only"
                      onChange={(e) => {
                        void handleMediaSelect(e.target.files, 'video');
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {uploadProgress != null && (
                  <div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                      <div
                        className="h-full bg-brand-cerulean transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-semibold text-brand-blue">
                      Uploading media... {uploadProgress}%
                    </p>
                  </div>
                )}

                {media.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-1">
                    {media.map((m) => (
                      <div
                        key={m.id}
                        className="relative h-20 w-24 overflow-hidden rounded-xl border border-border-subtle bg-surface-canvas"
                      >
                        {m.media_type === 'image' ? (
                          <img
                            src={getDonationMediaUrl(m.storage_path)}
                            alt="Donation preview"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center text-[10px] font-bold text-brand-teal">
                            <Video className="h-5 w-5" />
                            Video
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRemoveMedia(m)}
                          aria-label="Remove media"
                          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand-navy/80 text-white hover:bg-red-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* STEP 2: Category Specific Details */}
          {step === 2 && (
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-brand-navy">
                  2. Category Specific Details — {CATEGORY_META[category].label}
                </h2>
                <Badge variant={foodLocked ? 'mint' : 'blue'}>
                  {foodLocked ? 'Food Safety Required' : 'Item Details'}
                </Badge>
              </div>
              <CategorySpecificFields
                category={category}
                values={categoryDetails}
                errors={fieldErrors}
                onChange={handleCategoryDetailChange}
              />
            </Card>
          )}

          {/* STEP 3: Collection Details */}
          {step === 3 && (
            <Card padding="lg" className="space-y-4">
              <h2 className="text-base font-extrabold text-brand-navy">
                3. Collection &amp; Availability Details
              </h2>
              <p className="text-xs text-muted">
                Exact pickup address and phone number stay hidden on public feeds and reveal only
                after request acceptance.
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    label="Full Pickup Address *"
                    placeholder="House/Shop No., Street, Landmark"
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    error={fieldErrors.pickup_address}
                  />
                </div>
                <Input
                  label="City *"
                  placeholder="Coimbatore"
                  value={pickupCity}
                  onChange={(e) => setPickupCity(e.target.value)}
                  error={fieldErrors.pickup_city}
                />
                <Input
                  label="Pincode *"
                  placeholder="641001"
                  value={pickupPincode}
                  onChange={(e) => setPickupPincode(e.target.value)}
                  error={fieldErrors.pickup_pincode}
                />

                <div className="sm:col-span-2 rounded-2xl border border-border-subtle bg-surface-subtle p-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy">
                      <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                      Pickup Coordinates (15 km Org Matching) *
                    </span>
                    <button
                      type="button"
                      disabled={locating}
                      onClick={handleDetectLocation}
                      className="text-xs font-bold text-brand-blue hover:underline"
                    >
                      {locating ? 'Locating...' : 'Use Current Location'}
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Input
                      label="Latitude *"
                      placeholder="11.0168"
                      value={pickupLat}
                      onChange={(e) => setPickupLat(e.target.value)}
                      error={fieldErrors.pickup_lat}
                    />
                    <Input
                      label="Longitude *"
                      placeholder="76.9558"
                      value={pickupLng}
                      onChange={(e) => setPickupLng(e.target.value)}
                      error={fieldErrors.pickup_lng}
                    />
                  </div>
                </div>

                <Input
                  label="Contact Person Name *"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  error={fieldErrors.contact_name}
                />
                <Input
                  label="Contact Number *"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  error={fieldErrors.contact_phone}
                />
                <Input
                  label="Available Pickup Timings *"
                  placeholder="e.g. Today 5:00 PM - 8:30 PM"
                  value={pickupTimings}
                  onChange={(e) => setPickupTimings(e.target.value)}
                  error={fieldErrors.pickup_timings}
                />
                <Input
                  label="Listing Availability Deadline *"
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  error={fieldErrors.expires_at}
                />
                <div className="sm:col-span-2">
                  <Input
                    label="Collection Instructions (Optional)"
                    placeholder="e.g. Bring insulated container / call at gate"
                    value={collectionInstructions}
                    onChange={(e) => setCollectionInstructions(e.target.value)}
                  />
                </div>
              </div>
            </Card>
          )}

          {/* STEP 4: Preview & Submit */}
          {step === 4 && (
            <Card padding="lg" className="space-y-4">
              <h2 className="text-base font-extrabold text-brand-navy">
                4. Preview &amp; Publish Donation
              </h2>

              <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-base font-extrabold text-brand-navy">
                    {title || 'Untitled Donation'}
                  </p>
                  <Badge variant={foodLocked || pricingType === 'free' ? 'mint' : 'blue'}>
                    {foodLocked || pricingType === 'free'
                      ? 'Always Free'
                      : `Low Price: ₹${priceAmount || 0}`}
                  </Badge>
                </div>
                <p className="text-muted">
                  Category: <strong className="text-brand-navy">{CATEGORY_META[category].label}</strong> ·{' '}
                  Qty: <strong className="text-brand-navy">{quantityTotal || 0} {quantityUnit}</strong> ·{' '}
                  City: <strong className="text-brand-navy">{pickupCity || '—'}</strong>
                </p>
                <p className="text-muted">{description || 'No description entered yet.'}</p>
                <p className="text-muted">
                  Media attached: <strong className="text-brand-navy">{imageMedia.length} photo(s)</strong>
                  {videoMedia ? ' + 1 video' : ''}
                </p>
              </div>
            </Card>
          )}

          {/* Footer Wizard Controls */}
          <Card padding="md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {step > 1 && (
                  <Button
                    variant="outline"
                    size="md"
                    leftIcon={<ArrowLeft className="h-4 w-4" />}
                    onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
                  >
                    Back
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="md"
                  leftIcon={<Save className="h-4 w-4" />}
                  disabled={savingDraft || publishing}
                  onClick={() => void handleSaveDraft()}
                >
                  {savingDraft ? 'Saving...' : 'Save as Draft'}
                </Button>
              </div>

              {step < 4 ? (
                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
                >
                  Next Step
                </Button>
              ) : (
                <Button
                  variant="teal"
                  size="lg"
                  rightIcon={<CheckCircle2 className="h-4 w-4" />}
                  disabled={publishing || savingDraft}
                  onClick={() => void handlePublish()}
                >
                  {publishing ? 'Publishing...' : 'Publish Donation'}
                </Button>
              )}
            </div>
          </Card>
        </div>

        {/* Right Sidebar: Trust & Security + Donation Type (Reference #4) */}
        <div className="space-y-6 xl:col-span-4">
          <Card padding="lg">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-teal" />
              <h2 className="text-sm font-extrabold text-brand-navy">Trust &amp; Security</h2>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-brand-teal" />
                Photo &amp; food safety validation
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-brand-teal" />
                Duplicate listing detection
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-brand-teal" />
                Pickup address hidden until acceptance
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-brand-teal" />
                15 km verified org match notifications
              </li>
            </ul>
          </Card>

          <Card padding="lg" className="space-y-3">
            <div className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-brand-blue" />
              <h2 className="text-sm font-extrabold text-brand-navy">Donation Type</h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setPricingType('free');
                setPriceAmount('0');
              }}
              className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                pricingType === 'free'
                  ? 'border-brand-cerulean bg-brand-blue-soft/60'
                  : 'border-border-subtle bg-white hover:bg-surface-canvas'
              }`}
            >
              <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
              <div>
                <p className="text-xs font-bold text-brand-navy">Donate Free</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  Give surplus freely to verified organizations &amp; people in need.
                </p>
              </div>
            </button>

            {!foodLocked ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setPricingType('low_price')}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                    pricingType === 'low_price'
                      ? 'border-brand-teal bg-brand-mint-soft/70'
                      : 'border-border-subtle bg-white hover:bg-surface-canvas'
                  }`}
                >
                  <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" />
                  <div>
                    <p className="text-xs font-bold text-brand-navy">Sell at Low Price</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Non-food sales credit your separate Non-Food Sales Wallet after QR handover.
                    </p>
                  </div>
                </button>

                {pricingType === 'low_price' && (
                  <Input
                    label="Low Selling Price (INR) *"
                    type="number"
                    min={1}
                    placeholder="e.g. 250"
                    value={priceAmount}
                    onChange={(e) => setPriceAmount(e.target.value)}
                    error={fieldErrors.price_amount}
                  />
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#cdece5] bg-surplusly-mint-card p-3.5 text-xs text-brand-navy">
                <p className="font-bold">Food Always Free</p>
                <p className="mt-1 text-[11px] text-muted">
                  Food, Bakery, and Packaged Food listings are strictly free—selling price and
                  wallet earnings are disabled for all food categories.
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
