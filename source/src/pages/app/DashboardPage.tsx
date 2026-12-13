import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  HandHeart,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { DonorDashboard } from '@/components/dashboard/DonorDashboard';
import { ReceiverDashboard } from '@/components/dashboard/ReceiverDashboard';
import { ProfileSummaryBanner } from '@/components/dashboard/DashboardShared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchDonorDashboardData,
  fetchReceiverDashboardData,
  type DonorDashboardData,
  type ReceiverDashboardData,
} from '@/lib/dashboardService';
import { getEffectiveDashboardMode, isDualRoleUser } from '@/lib/roleUtils';
import type { ActiveDashboardRole } from '@/types/database';

export const DashboardPage: React.FC = () => {
  const { profile, organization, user, switchActiveRole } = useAuth();
  const location = useLocation();
  const verificationRequired = Boolean(
    (location.state as { verificationRequired?: boolean } | null)?.verificationRequired
  );

  const [donorData, setDonorData] = useState<DonorDashboardData | null>(null);
  const [receiverData, setReceiverData] = useState<ReceiverDashboardData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const effectiveMode = getEffectiveDashboardMode(profile);
  const dualRole = isDualRoleUser(profile);

  const handleSwitchMode = async (nextRole: ActiveDashboardRole) => {
    if (!profile || profile.role === 'admin' || effectiveMode === nextRole) return;
    setSwitchError(null);
    setSwitchingRole(true);
    const { error } = await switchActiveRole(nextRole);
    setSwitchingRole(false);
    if (error) {
      setSwitchError(error);
    }
  };

  const loadRoleDashboard = useCallback(async () => {
    if (!profile || profile.role === 'admin') return;
    setLoadingData(true);
    setDataError(null);
    try {
      if (effectiveMode === 'donor') {
        const result = await fetchDonorDashboardData(profile.id);
        setDonorData(result);
        setReceiverData(null);
      } else {
        const result = await fetchReceiverDashboardData(profile.id, organization?.id ?? null);
        setReceiverData(result);
        setDonorData(null);
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, [effectiveMode, organization?.id, profile]);

  useEffect(() => {
    void loadRoleDashboard();
  }, [loadRoleDashboard]);

  if (!profile) return null;

  const emailConfirmed = Boolean(user?.email_confirmed_at);

  return (
    <div className="space-y-6">
      {dualRole && (
        <Card padding="md" className="border-brand-blue/20 bg-white">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
                <ArrowLeftRight className="h-4 w-4" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-extrabold text-brand-navy">Workspace Role Mode</p>
                  <Badge variant={effectiveMode === 'donor' ? 'blue' : 'mint'}>
                    Active: {effectiveMode === 'donor' ? 'Donor' : 'Receiver'}
                  </Badge>
                </div>
                <p className="mt-0.5 text-[11px] text-muted">
                  Switch seamlessly between posting surplus donations and requesting items from other donors.
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-full border border-border-subtle bg-surface-canvas p-1">
              <button
                type="button"
                disabled={switchingRole}
                onClick={() => void handleSwitchMode('donor')}
                aria-pressed={effectiveMode === 'donor'}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                  effectiveMode === 'donor'
                    ? 'bg-brand-blue text-white shadow-xs'
                    : 'text-brand-navy hover:text-brand-blue'
                }`}
              >
                <HandHeart className="h-3.5 w-3.5" />
                Donor Mode
              </button>
              <button
                type="button"
                disabled={switchingRole}
                onClick={() => void handleSwitchMode('receiver')}
                aria-pressed={effectiveMode === 'receiver'}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                  effectiveMode === 'receiver'
                    ? 'bg-brand-teal text-white shadow-xs'
                    : 'text-brand-navy hover:text-brand-teal'
                }`}
              >
                <PackageCheck className="h-3.5 w-3.5" />
                Receiver Mode
              </button>
            </div>
          </div>

          {switchError && (
            <p role="alert" className="mt-2.5 text-xs font-semibold text-red-600">
              {switchError}
            </p>
          )}
        </Card>
      )}
      {verificationRequired && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Organization Verification Required</p>
            <p className="mt-0.5">
              Restricted receiver actions unlock once your organization reaches{' '}
              <code>approved</code> status.
            </p>
          </div>
        </div>
      )}

      {profile.role === 'admin' && (
        <div className="space-y-6">
          <ProfileSummaryBanner
            profile={profile}
            emailConfirmed={emailConfirmed}
            roleBadgeText="Platform Administrator"
            roleBadgeVariant="navy"
            subtitle="RLS verified admin session"
          />
          <Card padding="lg">
            <div className="flex items-center gap-2.5 text-brand-navy">
              <ShieldCheck className="h-5 w-5 text-brand-teal" />
              <h2 className="text-base font-extrabold">Admin Console</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Manage registered users, review platform roles, and prepare for upcoming
              organization verification and moderation queues.
            </p>
            <div className="mt-4">
              <Link
                to="/admin"
                className="inline-flex h-10 items-center rounded-full bg-brand-navy px-5 text-xs font-semibold text-white hover:opacity-90"
              >
                Open Admin Directory
              </Link>
            </div>
          </Card>
        </div>
      )}

      {profile.role !== 'admin' && loadingData && (
        <Card padding="lg">
          <div className="flex items-center gap-3 text-sm font-semibold text-brand-navy">
            <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
            Loading your {effectiveMode === 'receiver' ? 'Receiver' : 'Donor'} dashboard from
            Supabase...
          </div>
        </Card>
      )}

      {profile.role !== 'admin' && !loadingData && dataError && (
        <Card padding="lg" className="border-red-200">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">Could not load dashboard metrics</p>
                <p className="mt-0.5">{dataError}</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadRoleDashboard()}
            >
              Retry
            </Button>
          </div>
        </Card>
      )}

      {profile.role !== 'admin' && effectiveMode === 'donor' && !loadingData && donorData && (
        <DonorDashboard
          profile={profile}
          emailConfirmed={emailConfirmed}
          data={donorData}
        />
      )}

      {profile.role !== 'admin' && effectiveMode === 'receiver' && !loadingData && receiverData && (
        <ReceiverDashboard
          profile={profile}
          organization={organization}
          emailConfirmed={emailConfirmed}
          data={receiverData}
        />
      )}
    </div>
  );
};
