import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Upload, User as UserIcon } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { profileUpdateSchema } from '@/lib/validation/authSchemas';

export const ProfilePage: React.FC = () => {
  const { profile, updateProfile, uploadAvatar } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [defaultCity, setDefaultCity] = useState(profile?.default_city ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [discoveryRadius, setDiscoveryRadius] = useState(
    String(profile?.discovery_radius_km ?? 15)
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? '');
    setPhone(profile.phone ?? '');
    setDefaultCity(profile.default_city ?? '');
    setBio(profile.bio ?? '');
    setDiscoveryRadius(String(profile.discovery_radius_km ?? 15));
  }, [profile]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusMsg(null);

    const parsed = profileUpdateSchema.safeParse({
      full_name: fullName,
      phone,
      default_city: defaultCity,
      bio,
      discovery_radius_km: discoveryRadius,
    });

    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    const { error } = await updateProfile({
      full_name: parsed.data.full_name,
      phone: parsed.data.phone || null,
      default_city: parsed.data.default_city || null,
      bio: parsed.data.bio || null,
      discovery_radius_km: parsed.data.discovery_radius_km,
    });
    setSaving(false);

    if (error) {
      setStatusMsg({ type: 'error', text: error });
      return;
    }

    setStatusMsg({ type: 'success', text: 'Profile saved to Supabase.' });
  };

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    setUploadingAvatar(true);
    const { error } = await uploadAvatar(file);
    setUploadingAvatar(false);
    event.target.value = '';
    if (error) {
      setStatusMsg({ type: 'error', text: error });
    } else {
      setStatusMsg({ type: 'success', text: 'Profile avatar updated.' });
    }
  };

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name || 'Avatar'}
                className="h-16 w-16 rounded-full border border-border-subtle object-cover"
              />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-blue-soft text-brand-blue">
                <UserIcon className="h-7 w-7" />
              </span>
            )}
            <div>
              <h1 className="text-xl font-extrabold text-brand-navy">My Profile</h1>
              <p className="text-xs text-muted">{profile?.email}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge variant="blue">{profile?.role}</Badge>
                <Badge variant="mint">Trust Score {profile?.trust_score ?? 25}/100</Badge>
              </div>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border-subtle bg-white px-4 py-2 text-xs font-semibold text-brand-navy transition-colors hover:bg-surface-canvas">
            <Upload className="h-3.5 w-3.5 text-brand-blue" />
            {uploadingAvatar ? 'Uploading...' : 'Upload Avatar'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={uploadingAvatar}
              onChange={(e) => void handleAvatarChange(e)}
            />
          </label>
        </div>
      </Card>

      <Card padding="lg">
        <h2 className="text-base font-extrabold text-brand-navy">Personal &amp; Location Details</h2>
        <p className="mt-1 text-xs text-muted">
          Role and trust score are protected server-side and cannot be modified by users.
        </p>

        {statusMsg && (
          <div
            role="status"
            className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3 text-xs font-medium ${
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

        <form onSubmit={handleSave} className="mt-5 space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name *"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={fieldErrors.full_name}
              required
            />
            <Input
              label="Mobile Number"
              placeholder="+91 98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={fieldErrors.phone}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Default City"
              placeholder="e.g. Coimbatore"
              value={defaultCity}
              onChange={(e) => setDefaultCity(e.target.value)}
              error={fieldErrors.default_city}
            />
            <Input
              label="Discovery Radius (km)"
              type="number"
              min={1}
              max={100}
              value={discoveryRadius}
              onChange={(e) => setDiscoveryRadius(e.target.value)}
              error={fieldErrors.discovery_radius_km}
              hint="Default 15 km matching radius."
            />
          </div>

          <div>
            <label htmlFor="profile-bio" className="mb-1.5 block text-xs font-semibold text-brand-navy">
              About / Bio
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={300}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share a short note about your household, business, or community work..."
              className="w-full rounded-xl border border-border-subtle bg-white p-3 text-sm text-brand-navy placeholder:text-muted/75 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15"
            />
            {fieldErrors.bio && (
              <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.bio}</p>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" size="md" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
