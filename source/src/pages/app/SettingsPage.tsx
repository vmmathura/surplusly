import React, { useEffect, useState } from 'react';
import { AlertCircle, Bell, CheckCircle2, KeyRound, Lock, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import {
  DEFAULT_NOTIFICATION_PREFS,
  fetchNotificationPreferences,
  saveNotificationPreferences,
} from '@/lib/notificationService';
import { resetPasswordSchema } from '@/lib/validation/authSchemas';

type OptionalPrefKey =
  | 'donations_enabled'
  | 'requests_enabled'
  | 'pickup_enabled'
  | 'organization_enabled'
  | 'wallet_enabled';

const categoryPrefOptions: Array<{
  key: OptionalPrefKey;
  label: string;
  desc: string;
}> = [
  {
    key: 'donations_enabled',
    label: 'Donations & 15 km Matches',
    desc: 'Nearby verified donation alerts, expiry reminders, and cancelled listing updates.',
  },
  {
    key: 'requests_enabled',
    label: 'Requests & Approvals',
    desc: 'Notifications when requests are received, accepted, rejected, or cancelled.',
  },
  {
    key: 'pickup_enabled',
    label: 'Pickup & QR Collection',
    desc: 'Alerts when items are marked Ready for Pickup and QR collections complete.',
  },
  {
    key: 'organization_enabled',
    label: 'Organization Verification',
    desc: 'Updates for submitted, under-review, approved, or rejected verification reviews.',
  },
  {
    key: 'wallet_enabled',
    label: 'Non-Food Sales Wallet & Payouts',
    desc: 'Escrow confirmations, QR credits, withdrawals, and refunds (Food items remain always free).',
  },
];

export const SettingsPage: React.FC = () => {
  const { user, profile, updatePassword } = useAuth();

  const [prefs, setPrefs] = useState({
    donations_enabled:
      profile?.notification_preferences?.nearby_matches ??
      DEFAULT_NOTIFICATION_PREFS.donations_enabled,
    requests_enabled:
      profile?.notification_preferences?.request_updates ??
      DEFAULT_NOTIFICATION_PREFS.requests_enabled,
    pickup_enabled: DEFAULT_NOTIFICATION_PREFS.pickup_enabled,
    organization_enabled: DEFAULT_NOTIFICATION_PREFS.organization_enabled,
    wallet_enabled:
      profile?.notification_preferences?.wallet_updates ??
      DEFAULT_NOTIFICATION_PREFS.wallet_enabled,
    email_digest:
      profile?.notification_preferences?.email_digest ??
      DEFAULT_NOTIFICATION_PREFS.email_digest,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefMsg, setPrefMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdErrors, setPwdErrors] = useState<Record<string, string>>({});
  const [pwdMsg, setPwdMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    fetchNotificationPreferences()
      .then((row) => {
        if (!active) return;
        setPrefs({
          donations_enabled: row.donations_enabled,
          requests_enabled: row.requests_enabled,
          pickup_enabled: row.pickup_enabled,
          organization_enabled: row.organization_enabled,
          wallet_enabled: row.wallet_enabled,
          email_digest: row.email_digest,
        });
      })
      .catch(() => {
        // Fallback cleanly to profile summary defaults when table or offline fails
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleSavePrefs = async (event: React.FormEvent) => {
    event.preventDefault();
    setPrefMsg(null);
    setSavingPrefs(true);
    try {
      const saved = await saveNotificationPreferences(prefs);
      setPrefs({
        donations_enabled: saved.donations_enabled,
        requests_enabled: saved.requests_enabled,
        pickup_enabled: saved.pickup_enabled,
        organization_enabled: saved.organization_enabled,
        wallet_enabled: saved.wallet_enabled,
        email_digest: saved.email_digest,
      });
      setPrefMsg({ type: 'success', text: 'Notification preferences saved to Supabase.' });
    } catch (err) {
      setPrefMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save preferences.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setPwdMsg(null);
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errs[key]) errs[key] = issue.message;
      }
      setPwdErrors(errs);
      return;
    }

    setPwdErrors({});
    setSavingPwd(true);
    const { error } = await updatePassword(parsed.data.password);
    setSavingPwd(false);

    if (error) {
      setPwdMsg({ type: 'error', text: error });
      return;
    }

    setPassword('');
    setConfirmPassword('');
    setPwdMsg({ type: 'success', text: 'Password updated successfully.' });
  };

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Bell className="h-5 w-5 text-brand-blue" />
            <h1 className="text-xl font-extrabold text-brand-navy">Notification Preferences</h1>
          </div>
          <Badge variant="mint">In-App Notifications Active</Badge>
        </div>
        <p className="mt-1 text-xs text-muted">
          Persisted in Supabase `notification_preferences` and enforced by server triggers. Email/SMS delivery requires configuring an external mail/SMS provider.
        </p>

        {prefMsg && (
          <div
            role="status"
            className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3 text-xs font-medium ${
              prefMsg.type === 'success'
                ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {prefMsg.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{prefMsg.text}</span>
          </div>
        )}

        <form onSubmit={handleSavePrefs} className="mt-5 space-y-3">
          {categoryPrefOptions.map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-border-subtle bg-surface-subtle p-4"
            >
              <div>
                <p className="text-sm font-bold text-brand-navy">{item.label}</p>
                <p className="mt-0.5 text-xs text-muted">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={prefs[item.key]}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="mt-1 h-4 w-4 rounded border-border-subtle text-brand-blue focus:ring-brand-blue"
              />
            </label>
          ))}

          {/* Security-Critical Notifications Locked Enabled */}
          <div className="flex items-start justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-brand-navy">Security Alerts</p>
                  <Badge variant="amber" icon={<Lock className="h-3 w-3" />}>
                    Always Enabled
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  Account suspension, role changes, and critical security alerts cannot be disabled.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="Security Alerts (Always Enabled)"
              checked
              disabled
              readOnly
              className="mt-1 h-4 w-4 cursor-not-allowed rounded border-amber-300 text-amber-600"
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" size="md" disabled={savingPrefs}>
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </Button>
          </div>
        </form>
      </Card>

      <Card padding="lg">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-brand-teal" />
          <h2 className="text-lg font-extrabold text-brand-navy">Security &amp; Password</h2>
        </div>

        {pwdMsg && (
          <div
            role="status"
            className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3 text-xs font-medium ${
              pwdMsg.type === 'success'
                ? 'border-[#cdece5] bg-brand-mint-soft text-[#007B68]'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {pwdMsg.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{pwdMsg.text}</span>
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="mt-4 space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="New Password"
              type="password"
              placeholder="Min 8 chars, 1 uppercase & 1 number"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={pwdErrors.password}
            />
            <Input
              label="Confirm New Password"
              type="password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={pwdErrors.confirmPassword}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="outline" size="md" disabled={savingPwd}>
              {savingPwd ? 'Updating...' : 'Update Password'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
