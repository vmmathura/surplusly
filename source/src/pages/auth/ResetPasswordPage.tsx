import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { resetPasswordSchema } from '@/lib/validation/authSchemas';

export const ResetPasswordPage: React.FC = () => {
  const { updatePassword, session, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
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
    setSubmitting(true);
    const { error } = await updatePassword(parsed.data.password);
    setSubmitting(false);

    if (error) {
      setFormError(error);
      return;
    }
    setUpdated(true);
  };

  return (
    <AuthSplitLayout
      title="Choose a new password"
      subtitle="Use a strong password with at least 8 characters, an uppercase letter, and a number."
    >
      {updated ? (
        <div className="space-y-4 rounded-2xl border border-[#cdece5] bg-surplusly-mint-card p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-teal" />
            <div>
              <p className="text-sm font-bold text-brand-navy">Password updated</p>
              <p className="mt-1 text-xs text-muted">
                Your password has been updated cleanly.
              </p>
            </div>
          </div>
          <Button variant="primary" size="md" onClick={() => navigate('/dashboard')}>
            Continue to Dashboard
          </Button>
        </div>
      ) : !session ? (
        <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-bold">Recovery session required</p>
          <p>
            Open this page from the password reset link sent to your email, or request a new
            link.
          </p>
          <Link
            to="/forgot-password"
            className="inline-block font-bold text-brand-blue hover:underline"
          >
            Request password reset link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="New Password"
            type="password"
            placeholder="Min 8 chars, 1 uppercase & 1 number"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
          />

          <Input
            label="Confirm New Password"
            type="password"
            placeholder="Re-enter your new password"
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
            {submitting ? 'Updating password...' : 'Update password'}
          </Button>
        </form>
      )}
    </AuthSplitLayout>
  );
};
