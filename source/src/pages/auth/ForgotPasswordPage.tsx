import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { forgotPasswordSchema } from '@/lib/validation/authSchemas';

export const ForgotPasswordPage: React.FC = () => {
  const { sendPasswordReset, isConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message);
      return;
    }
    setEmailError(undefined);
    setSubmitting(true);
    const { error } = await sendPasswordReset(parsed.data.email);
    setSubmitting(false);
    if (error) {
      setFormError(error);
      return;
    }
    setSent(true);
  };

  return (
    <AuthSplitLayout
      title="Reset your password"
      subtitle="Enter your registered email and we will send a recovery link."
    >
      {sent ? (
        <div className="space-y-4 rounded-2xl border border-[#cdece5] bg-surplusly-mint-card p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-teal" />
            <div>
              <p className="text-sm font-bold text-brand-navy">Recovery email sent</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Check <strong className="text-brand-navy">{email}</strong> for your password
                reset link.
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex h-10 items-center rounded-full bg-brand-cerulean px-5 text-sm font-semibold text-white shadow-cta hover:bg-brand-blue"
          >
            Return to Sign In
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
            label="Email address"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={!isConfigured || submitting}
          >
            {submitting ? 'Sending reset link...' : 'Send reset link'}
          </Button>

          <p className="pt-2 text-center text-xs text-muted">
            Remembered your password?{' '}
            <Link to="/login" className="font-bold text-brand-blue hover:underline">
              Back to Sign In
            </Link>
          </p>
        </form>
      )}
    </AuthSplitLayout>
  );
};
