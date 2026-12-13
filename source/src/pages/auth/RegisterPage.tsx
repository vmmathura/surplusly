import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  HandHeart,
  Info,
  UserCheck,
} from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { registerSchema } from '@/lib/validation/authSchemas';
import { ORGANIZATION_TYPES } from '@/lib/validation/organizationSchemas';
import type { AccountSignupType, PublicSignupRole } from '@/types/database';

type FieldErrors = Partial<Record<string, string>>;

const ACCOUNT_OPTIONS: Array<{
  type: AccountSignupType;
  label: string;
  subtitle: string;
  baseRole: PublicSignupRole;
  icon: React.ReactNode;
}> = [
  {
    type: 'donor',
    label: 'Donor',
    subtitle: 'Post surplus food & useful items',
    baseRole: 'donor',
    icon: <HandHeart className="h-4 w-4 text-brand-blue" />,
  },
  {
    type: 'individual_receiver',
    label: 'Individual Receiver',
    subtitle: 'Browse & request nearby items',
    baseRole: 'receiver',
    icon: <UserCheck className="h-4 w-4 text-brand-teal" />,
  },
  {
    type: 'organization_receiver',
    label: 'Receiver Org',
    subtitle: 'NGO, orphanage, shelter, charity, ashram',
    baseRole: 'receiver',
    icon: <Building2 className="h-4 w-4 text-brand-blue" />,
  },
  {
    type: 'both',
    label: 'Both Roles',
    subtitle: 'Donate surplus & claim from others',
    baseRole: 'donor',
    icon: <ArrowLeftRight className="h-4 w-4 text-brand-teal" />,
  },
];

export const RegisterPage: React.FC = () => {
  const { signUpWithEmail, signInWithGoogle, isConfigured } = useAuth();
  const navigate = useNavigate();

  const [accountType, setAccountType] = useState<AccountSignupType>('donor');
  const [enableDualRole, setEnableDualRole] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Organization Receiver registration fields
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState<(typeof ORGANIZATION_TYPES)[number]>('NGO');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [authorizedPerson, setAuthorizedPerson] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgAddress, setOrgAddress] = useState('');
  const [orgCity, setOrgCity] = useState('');
  const [orgState, setOrgState] = useState('');
  const [orgPincode, setOrgPincode] = useState('');
  const [orgDescription, setOrgDescription] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);

  const selectedOption =
    ACCOUNT_OPTIONS.find((opt) => opt.type === accountType) ?? ACCOUNT_OPTIONS[0];

  const isOrgReceiver = accountType === 'organization_receiver';
  const showDualRoleToggle =
    accountType === 'donor' || accountType === 'individual_receiver';

  const handleSelectAccountType = (type: AccountSignupType) => {
    setAccountType(type);
    setEnableDualRole(type === 'both');
    setFieldErrors({});
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsed = registerSchema.safeParse({
      fullName,
      email,
      role: selectedOption.baseRole,
      accountType,
      enableDualRole: accountType === 'both' || enableDualRole,
      ...(isOrgReceiver
        ? {
            organizationName,
            organizationType,
            registrationNumber,
            authorizedPerson: authorizedPerson || fullName,
            officialEmail: officialEmail || email,
            orgPhone,
            orgAddress,
            orgCity,
            orgState,
            orgPincode,
            orgDescription,
          }
        : {}),
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const errs: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    const result = await signUpWithEmail({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      password: parsed.data.password,
      role: parsed.data.role,
      accountType,
      enableDualRole: accountType === 'both' || enableDualRole,
      organization: isOrgReceiver
        ? {
            name: parsed.data.organizationName!,
            orgType: parsed.data.organizationType!,
            registrationNumber: parsed.data.registrationNumber ?? '',
            authorizedPerson: parsed.data.authorizedPerson!,
            officialEmail: parsed.data.officialEmail!,
            phone: parsed.data.orgPhone!,
            address: parsed.data.orgAddress!,
            city: parsed.data.orgCity!,
            state: parsed.data.orgState ?? '',
            pincode: parsed.data.orgPincode!,
            description: parsed.data.orgDescription!,
          }
        : undefined,
    });

    setSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    if (result.requiresEmailConfirmation) {
      setConfirmationSent(true);
      return;
    }

    navigate(isOrgReceiver ? '/organization/verification' : '/dashboard', {
      replace: true,
    });
  };

  const handleGoogleSignUp = async () => {
    setFormError(null);
    setOauthLoading(true);
    const { error } = await signInWithGoogle(selectedOption.baseRole);
    setOauthLoading(false);
    if (error) setFormError(error);
  };

  if (confirmationSent) {
    return (
      <AuthSplitLayout
        title="Verify your email"
        subtitle="One quick confirmation before accessing your Surplusly account."
      >
        <div className="space-y-5 rounded-2xl border border-brand-teal/25 bg-brand-mint-soft/60 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-teal" />
            <div>
              <h2 className="text-sm font-extrabold text-brand-navy">
                Confirmation link sent
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                We sent a verification email to{' '}
                <strong className="text-brand-navy">{email}</strong>. Open the link in your
                inbox to activate your account
                {isOrgReceiver
                  ? ', then upload your registration documents on the Organization Verification page.'
                  : '.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/login"
              className="inline-flex h-10 items-center justify-center rounded-full bg-brand-cerulean px-5 text-xs font-semibold text-white hover:opacity-95"
            >
              Proceed to Sign In
            </Link>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmationSent(false)}
            >
              Use a different email
            </Button>
          </div>
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout
      title="Create an account"
      subtitle="Join Surplusly as a Donor, Individual Receiver, Verified Organization, or Both."
    >
      <div className="space-y-4">
        <Button
          type="button"
          variant="outline"
          size="lg"
          fullWidth
          disabled={!isConfigured || oauthLoading}
          onClick={handleGoogleSignUp}
        >
          <span className="inline-flex items-center gap-2">
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            {oauthLoading ? 'Connecting to Google...' : 'Continue with Google'}
          </span>
        </Button>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-border-subtle" />
          <span className="mx-3 text-[11px] font-medium text-muted">
            or register with email
          </span>
          <div className="flex-grow border-t border-border-subtle" />
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Role Selector */}
          <div>
            <p className="mb-2 text-xs font-semibold text-brand-navy">
              Select Account Type
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ACCOUNT_OPTIONS.map((option) => {
                const selected = accountType === option.type;
                return (
                  <button
                    key={option.type}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectAccountType(option.type)}
                    className={`flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-brand-blue bg-brand-blue-soft/60 shadow-sm ring-1 ring-brand-blue/30'
                        : 'border-border-subtle bg-white hover:border-brand-blue/40 hover:bg-surface-canvas'
                    }`}
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs">
                      {option.icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-brand-navy">
                        {option.label}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                        {option.subtitle}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {showDualRoleToggle && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-brand-teal/25 bg-brand-mint-soft/50 p-3 text-xs text-brand-navy">
              <input
                type="checkbox"
                checked={enableDualRole}
                onChange={(e) => setEnableDualRole(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border-subtle text-brand-teal focus:ring-brand-teal"
              />
              <span>
                <strong className="font-bold">Enable Dual-Role access</strong> — Switch
                between Donor and Receiver modes anytime using one account (you cannot
                request your own donations).
              </span>
            </label>
          )}

          <Input
            label="Full Name"
            autoComplete="name"
            placeholder="e.g. Aishwarya S.D"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.fullName}
            required
          />

          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            required
          />

          {/* Organization Receiver Additional Details */}
          {isOrgReceiver && (
            <div className="space-y-3.5 rounded-2xl border border-brand-blue/25 bg-surface-canvas p-4">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
                <div>
                  <p className="text-xs font-extrabold text-brand-navy">
                    Organization Details &amp; Verification Gate
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                    Organization accounts stay <strong>Pending</strong> until an Admin
                    verifies your registration certificate or supporting proof. You will
                    upload documents immediately after account creation.
                  </p>
                </div>
              </div>

              <Input
                label="Organization Name *"
                placeholder="e.g. Seva Care Orphanage"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                error={fieldErrors.organizationName}
                required
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-brand-navy">
                    Organization Type *
                  </label>
                  <select
                    aria-label="Organization Type"
                    value={organizationType}
                    onChange={(e) =>
                      setOrganizationType(e.target.value as (typeof ORGANIZATION_TYPES)[number])
                    }
                    className="h-11 w-full rounded-xl border border-border-subtle bg-white px-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none"
                  >
                    {ORGANIZATION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.organizationType && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {fieldErrors.organizationType}
                    </p>
                  )}
                </div>

                <Input
                  label="Registration No. (if registered)"
                  placeholder="e.g. TN/2025/04789"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  error={fieldErrors.registrationNumber}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Contact Person *"
                  placeholder="Authorized representative"
                  value={authorizedPerson}
                  onChange={(e) => setAuthorizedPerson(e.target.value)}
                  error={fieldErrors.authorizedPerson}
                />
                <Input
                  label="Official Organization Email *"
                  type="email"
                  placeholder="contact@organization.org"
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                  error={fieldErrors.officialEmail}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Organization Phone *"
                  placeholder="+91 98765 43210"
                  value={orgPhone}
                  onChange={(e) => setOrgPhone(e.target.value)}
                  error={fieldErrors.orgPhone}
                />
                <Input
                  label="Pincode / ZIP *"
                  placeholder="641001"
                  value={orgPincode}
                  onChange={(e) => setOrgPincode(e.target.value)}
                  error={fieldErrors.orgPincode}
                />
              </div>

              <Input
                label="Full Organization Address *"
                placeholder="Building, street, locality, landmark"
                value={orgAddress}
                onChange={(e) => setOrgAddress(e.target.value)}
                error={fieldErrors.orgAddress}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="City *"
                  placeholder="e.g. Coimbatore"
                  value={orgCity}
                  onChange={(e) => setOrgCity(e.target.value)}
                  error={fieldErrors.orgCity}
                />
                <Input
                  label="State"
                  placeholder="e.g. Tamil Nadu"
                  value={orgState}
                  onChange={(e) => setOrgState(e.target.value)}
                  error={fieldErrors.orgState}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-brand-navy">
                  Organization Description *
                </label>
                <textarea
                  rows={3}
                  value={orgDescription}
                  onChange={(e) => setOrgDescription(e.target.value)}
                  placeholder="Describe who you serve, daily beneficiary count, and how donated items are distributed..."
                  className="w-full rounded-xl border border-border-subtle bg-white p-3 text-sm text-brand-navy focus:border-brand-blue focus:outline-none"
                />
                {fieldErrors.orgDescription && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {fieldErrors.orgDescription}
                  </p>
                )}
              </div>
            </div>
          )}

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Min 8 chars, 1 uppercase & 1 number"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            rightAddon={
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:text-brand-navy"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPassword ? 'Hide' : 'Show'}
              </button>
            }
            required
          />

          <Input
            label="Confirm Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={fieldErrors.confirmPassword}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={!isConfigured || submitting}
          >
            {submitting
              ? 'Creating account...'
              : isOrgReceiver
                ? 'Create Organization Account'
                : 'Create account'}
          </Button>
        </form>

        <p className="pt-1 text-center text-xs text-muted sm:text-sm">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-brand-blue hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
};
