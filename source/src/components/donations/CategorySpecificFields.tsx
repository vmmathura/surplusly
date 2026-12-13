import React from 'react';
import { Input } from '@/components/ui/Input';
import type { DonationCategory } from '@/types/database';

interface CategorySpecificFieldsProps {
  category: DonationCategory;
  values: Record<string, unknown>;
  errors: Record<string, string>;
  onChange: (key: string, value: unknown) => void;
}

function strVal(values: Record<string, unknown>, key: string, fallback = ''): string {
  const v = values[key];
  return typeof v === 'string' ? v : fallback;
}

const selectCls =
  'h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15';

export const CategorySpecificFields: React.FC<CategorySpecificFieldsProps> = ({
  category,
  values,
  errors,
  onChange,
}) => {
  if (category === 'food') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Preparation Date & Time *"
          type="datetime-local"
          value={strVal(values, 'preparation_datetime')}
          onChange={(e) => onChange('preparation_datetime', e.target.value)}
          error={errors.preparation_datetime}
        />
        <Input
          label="Collection Deadline *"
          type="datetime-local"
          value={strVal(values, 'collection_deadline')}
          onChange={(e) => onChange('collection_deadline', e.target.value)}
          error={errors.collection_deadline}
        />

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Packed Status *
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(['Packed', 'Unpacked'] as const).map((status) => {
              const selected = strVal(values, 'packed_status', 'Packed') === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => onChange('packed_status', status)}
                  className={`h-11 rounded-xl border text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-brand-cerulean bg-brand-blue-soft text-brand-blue'
                      : 'border-border-subtle bg-white text-brand-navy hover:bg-surface-canvas'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>
          {errors.packed_status && (
            <p className="mt-1 text-xs font-medium text-red-600">{errors.packed_status}</p>
          )}
        </div>

        <div>
          <label htmlFor="food-storage" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Storage Details *
          </label>
          <select
            id="food-storage"
            value={strVal(values, 'storage_details', 'Room Temperature')}
            onChange={(e) => onChange('storage_details', e.target.value)}
            className={selectCls}
          >
            <option value="Room Temperature">Room Temperature</option>
            <option value="Refrigerated">Refrigerated</option>
            <option value="Hot / Insulated">Hot / Insulated</option>
            <option value="Frozen">Frozen</option>
          </select>
          {errors.storage_details && (
            <p className="mt-1 text-xs font-medium text-red-600">{errors.storage_details}</p>
          )}
        </div>

        <div>
          <label htmlFor="food-type" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Dietary Type
          </label>
          <select
            id="food-type"
            value={strVal(values, 'food_type', 'Vegetarian')}
            onChange={(e) => onChange('food_type', e.target.value)}
            className={selectCls}
          >
            <option value="Vegetarian">Vegetarian</option>
            <option value="Vegan">Vegan</option>
            <option value="Non-Vegetarian">Non-Vegetarian</option>
            <option value="Mixed">Mixed</option>
          </select>
        </div>

        <Input
          label="FSSAI Number (if available)"
          placeholder="14-digit FSSAI registration number"
          value={strVal(values, 'fssai_number')}
          onChange={(e) => onChange('fssai_number', e.target.value)}
        />

        <div className="sm:col-span-2">
          <Input
            label="Allergen Info (Optional)"
            placeholder="e.g. Contains dairy, nuts, gluten"
            value={strVal(values, 'allergens')}
            onChange={(e) => onChange('allergens', e.target.value)}
          />
        </div>
      </div>
    );
  }

  if (category === 'bakery') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Baked Date & Time *"
          type="datetime-local"
          value={strVal(values, 'baked_datetime')}
          onChange={(e) => onChange('baked_datetime', e.target.value)}
          error={errors.baked_datetime}
        />
        <Input
          label="Best-Before / Collection Deadline *"
          type="datetime-local"
          value={strVal(values, 'collection_deadline')}
          onChange={(e) => onChange('collection_deadline', e.target.value)}
          error={errors.collection_deadline}
        />

        <div>
          <label htmlFor="bakery-packed" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Packed Status *
          </label>
          <select
            id="bakery-packed"
            value={strVal(values, 'packed_status', 'Packed')}
            onChange={(e) => onChange('packed_status', e.target.value)}
            className={selectCls}
          >
            <option value="Packed">Packed</option>
            <option value="Unpacked">Unpacked</option>
          </select>
        </div>

        <div>
          <label htmlFor="bakery-storage" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Storage Conditions *
          </label>
          <select
            id="bakery-storage"
            value={strVal(values, 'storage_details', 'Room Temperature')}
            onChange={(e) => onChange('storage_details', e.target.value)}
            className={selectCls}
          >
            <option value="Room Temperature">Room Temperature</option>
            <option value="Refrigerated">Refrigerated</option>
            <option value="Airtight Container">Airtight Container</option>
          </select>
        </div>

        <div>
          <label htmlFor="bakery-egg" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Dietary Info
          </label>
          <select
            id="bakery-egg"
            value={strVal(values, 'dietary_info', 'Veg / Eggless')}
            onChange={(e) => onChange('dietary_info', e.target.value)}
            className={selectCls}
          >
            <option value="Veg / Eggless">Veg / Eggless</option>
            <option value="Contains Egg">Contains Egg</option>
          </select>
        </div>

        <Input
          label="FSSAI Number (if available)"
          placeholder="Optional FSSAI license no."
          value={strVal(values, 'fssai_number')}
          onChange={(e) => onChange('fssai_number', e.target.value)}
        />
      </div>
    );
  }

  if (category === 'packaged_food') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Brand Name *"
          placeholder="e.g. Aashirvaad / Britannia"
          value={strVal(values, 'brand_name')}
          onChange={(e) => onChange('brand_name', e.target.value)}
          error={errors.brand_name}
        />
        <Input
          label="Package Expiry Date *"
          type="date"
          value={strVal(values, 'expiry_date')}
          onChange={(e) => onChange('expiry_date', e.target.value)}
          error={errors.expiry_date}
        />
        <Input
          label="Collection Deadline *"
          type="datetime-local"
          value={strVal(values, 'collection_deadline')}
          onChange={(e) => onChange('collection_deadline', e.target.value)}
          error={errors.collection_deadline}
        />

        <div>
          <label htmlFor="pkg-storage" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Storage Conditions *
          </label>
          <select
            id="pkg-storage"
            value={strVal(values, 'storage_details', 'Dry / Cool Place')}
            onChange={(e) => onChange('storage_details', e.target.value)}
            className={selectCls}
          >
            <option value="Dry / Cool Place">Dry / Cool Place</option>
            <option value="Refrigerated">Refrigerated</option>
            <option value="Frozen">Frozen</option>
          </select>
        </div>

        <div>
          <label htmlFor="pkg-seal" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Seal Verification *
          </label>
          <select
            id="pkg-seal"
            value={strVal(values, 'seal_status', 'Factory Sealed')}
            onChange={(e) => onChange('seal_status', e.target.value)}
            className={selectCls}
          >
            <option value="Factory Sealed">Factory Sealed (Unopened)</option>
          </select>
          {errors.seal_status && (
            <p className="mt-1 text-xs font-medium text-red-600">{errors.seal_status}</p>
          )}
        </div>

        <Input
          label="Batch / FSSAI Info (Optional)"
          placeholder="Batch or FSSAI code"
          value={strVal(values, 'batch_or_fssai')}
          onChange={(e) => onChange('batch_or_fssai', e.target.value)}
        />
      </div>
    );
  }

  if (category === 'electronics') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Brand & Model *"
          placeholder="e.g. Dell Latitude 5410"
          value={strVal(values, 'brand_model')}
          onChange={(e) => onChange('brand_model', e.target.value)}
          error={errors.brand_model}
        />

        <div>
          <label htmlFor="elec-cond" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Condition *
          </label>
          <select
            id="elec-cond"
            value={strVal(values, 'condition', 'Good')}
            onChange={(e) => onChange('condition', e.target.value)}
            className={selectCls}
          >
            <option value="Like New">Like New</option>
            <option value="Good">Good</option>
            <option value="Fair / Working">Fair / Working</option>
            <option value="Needs Minor Repair">Needs Minor Repair</option>
          </select>
        </div>

        <div>
          <label htmlFor="elec-work" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Working Status *
          </label>
          <select
            id="elec-work"
            value={strVal(values, 'working_status', 'Fully Working')}
            onChange={(e) => onChange('working_status', e.target.value)}
            className={selectCls}
          >
            <option value="Fully Working">Fully Working</option>
            <option value="Partially Working">Partially Working</option>
          </select>
        </div>

        <Input
          label="Accessories Included"
          placeholder="e.g. Charger, laptop bag"
          value={strVal(values, 'accessories_included')}
          onChange={(e) => onChange('accessories_included', e.target.value)}
        />

        <div className="sm:col-span-2">
          <Input
            label="Condition Details"
            placeholder="Battery health, minor scratches, or repair notes"
            value={strVal(values, 'condition_notes')}
            onChange={(e) => onChange('condition_notes', e.target.value)}
          />
        </div>
      </div>
    );
  }

  if (category === 'clothes') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cloth-type" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Clothing Type *
          </label>
          <select
            id="cloth-type"
            value={strVal(values, 'clothing_type', 'Winter Wear')}
            onChange={(e) => onChange('clothing_type', e.target.value)}
            className={selectCls}
          >
            <option value="Tops/Shirts">Tops/Shirts</option>
            <option value="Pants/Trousers">Pants/Trousers</option>
            <option value="Winter Wear">Winter Wear</option>
            <option value="Kids Wear">Kids Wear</option>
            <option value="Ethnic">Ethnic</option>
            <option value="Footwear">Footwear</option>
            <option value="Uniforms">Uniforms</option>
            <option value="Mixed">Mixed</option>
          </select>
        </div>

        <div>
          <label htmlFor="cloth-size" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Size *
          </label>
          <select
            id="cloth-size"
            value={strVal(values, 'size_range', 'Assorted')}
            onChange={(e) => onChange('size_range', e.target.value)}
            className={selectCls}
          >
            {['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size', 'Kids (Age)', 'Assorted'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="cloth-gender" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Gender / Fit *
          </label>
          <select
            id="cloth-gender"
            value={strVal(values, 'gender_target', 'Unisex')}
            onChange={(e) => onChange('gender_target', e.target.value)}
            className={selectCls}
          >
            <option value="Men">Men</option>
            <option value="Women">Women</option>
            <option value="Kids">Kids</option>
            <option value="Unisex">Unisex</option>
          </select>
        </div>

        <div>
          <label htmlFor="cloth-cond" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Condition *
          </label>
          <select
            id="cloth-cond"
            value={strVal(values, 'condition', 'Clean & Wearable')}
            onChange={(e) => onChange('condition', e.target.value)}
            className={selectCls}
          >
            <option value="New with Tags">New with Tags</option>
            <option value="Gently Used">Gently Used</option>
            <option value="Clean & Wearable">Clean &amp; Wearable</option>
          </select>
        </div>

        <label className="sm:col-span-2 flex items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs font-semibold text-brand-navy">
          <input
            type="checkbox"
            checked={Boolean(values.washed_sanitized)}
            onChange={(e) => onChange('washed_sanitized', e.target.checked)}
            className="h-4 w-4 rounded border-border-subtle text-brand-blue"
          />
          I confirm these clothes are washed, clean, and ready to wear. *
        </label>
        {errors.washed_sanitized && (
          <p className="sm:col-span-2 text-xs font-medium text-red-600">{errors.washed_sanitized}</p>
        )}
      </div>
    );
  }

  if (category === 'books') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="book-genre" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Book Type / Category *
          </label>
          <select
            id="book-genre"
            value={strVal(values, 'book_genre_subject', 'Academic / Textbooks')}
            onChange={(e) => onChange('book_genre_subject', e.target.value)}
            className={selectCls}
          >
            <option value="Academic / Textbooks">Academic / Textbooks</option>
            <option value="Competitive Exams">Competitive Exams</option>
            <option value="Fiction">Fiction</option>
            <option value="Non-Fiction">Non-Fiction</option>
            <option value="Children's Books">Children&apos;s Books</option>
            <option value="Reference">Reference</option>
          </select>
        </div>

        <Input
          label="Language *"
          placeholder="e.g. English, Tamil, Hindi"
          value={strVal(values, 'language', 'English')}
          onChange={(e) => onChange('language', e.target.value)}
          error={errors.language}
        />

        <div>
          <label htmlFor="book-cond" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Condition *
          </label>
          <select
            id="book-cond"
            value={strVal(values, 'condition', 'Good')}
            onChange={(e) => onChange('condition', e.target.value)}
            className={selectCls}
          >
            <option value="New">New</option>
            <option value="Good">Good</option>
            <option value="Readable / Annotated">Readable / Annotated</option>
          </select>
        </div>

        <Input
          label="Education Level (Optional)"
          placeholder="e.g. High School, College"
          value={strVal(values, 'education_level')}
          onChange={(e) => onChange('education_level', e.target.value)}
        />
      </div>
    );
  }

  if (category === 'stationery') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="stat-sub" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Stationery Type *
          </label>
          <select
            id="stat-sub"
            value={strVal(values, 'item_subtype', 'Notebooks')}
            onChange={(e) => onChange('item_subtype', e.target.value)}
            className={selectCls}
          >
            <option value="Notebooks">Notebooks</option>
            <option value="Pens/Pencils">Pens/Pencils</option>
            <option value="Art Supplies">Art Supplies</option>
            <option value="Geometry/Calculators">Geometry/Calculators</option>
            <option value="Backpacks">Backpacks</option>
            <option value="Mixed Kit">Mixed Kit</option>
          </select>
        </div>

        <div>
          <label htmlFor="stat-cond" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Condition *
          </label>
          <select
            id="stat-cond"
            value={strVal(values, 'condition', 'Unused Surplus')}
            onChange={(e) => onChange('condition', e.target.value)}
            className={selectCls}
          >
            <option value="Brand New">Brand New</option>
            <option value="Unused Surplus">Unused Surplus</option>
            <option value="Gently Used">Gently Used</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <Input
            label="Suitable For (Optional)"
            placeholder="e.g. School Students, Art Class"
            value={strVal(values, 'suitable_for')}
            onChange={(e) => onChange('suitable_for', e.target.value)}
          />
        </div>
      </div>
    );
  }

  if (category === 'household') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="house-type" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Household Item Type *
          </label>
          <select
            id="house-type"
            value={strVal(values, 'item_type', 'Kitchenware')}
            onChange={(e) => onChange('item_type', e.target.value)}
            className={selectCls}
          >
            <option value="Furniture">Furniture</option>
            <option value="Kitchenware">Kitchenware</option>
            <option value="Bedding/Linens">Bedding/Linens</option>
            <option value="Appliances">Appliances</option>
            <option value="Cleaning/Storage">Cleaning/Storage</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div>
          <label htmlFor="house-cond" className="mb-1.5 block text-xs font-semibold text-brand-navy">
            Condition *
          </label>
          <select
            id="house-cond"
            value={strVal(values, 'condition', 'Good')}
            onChange={(e) => onChange('condition', e.target.value)}
            className={selectCls}
          >
            <option value="New">New</option>
            <option value="Good">Good</option>
            <option value="Fair">Fair</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <Input
            label="Dimensions / Weight (Optional)"
            placeholder="e.g. 4 ft table, fits in hatchback"
            value={strVal(values, 'dimensions_or_weight')}
            onChange={(e) => onChange('dimensions_or_weight', e.target.value)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Input
        label="Item Category Label *"
        placeholder="e.g. Wheelchair, Sports Kit"
        value={strVal(values, 'item_type_label')}
        onChange={(e) => onChange('item_type_label', e.target.value)}
        error={errors.item_type_label}
      />
      <div>
        <label htmlFor="other-cond" className="mb-1.5 block text-xs font-semibold text-brand-navy">
          Condition *
        </label>
        <select
          id="other-cond"
          value={strVal(values, 'condition', 'Good')}
          onChange={(e) => onChange('condition', e.target.value)}
          className={selectCls}
        >
          <option value="New">New</option>
          <option value="Good">Good</option>
          <option value="Fair">Fair</option>
        </select>
      </div>
      <div className="sm:col-span-2">
        <Input
          label="Usage Notes (Optional)"
          placeholder="Helpful details for pickup or usage"
          value={strVal(values, 'usage_notes')}
          onChange={(e) => onChange('usage_notes', e.target.value)}
        />
      </div>
    </div>
  );
};
