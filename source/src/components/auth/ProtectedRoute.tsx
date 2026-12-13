import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AlertTriangle, Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  canAccessReceiverActions,
  hasDonorCapability,
  hasReceiverCapability,
} from '@/lib/roleUtils';
import type { UserRole } from '@/types/database';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  requireVerifiedOrg?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  requireVerifiedOrg = false,
}) => {
  const { user, profile, organization, loading, profileError, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas">
        <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-white px-6 py-4 shadow-card">
          <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
          <span className="text-sm font-semibold text-brand-navy">
            Verifying Surplusly session...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (profileError || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas p-4">
        <Card padding="lg" className="max-w-md text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
          <h1 className="mt-3 text-lg font-extrabold text-brand-navy">
            Profile Record Unavailable
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {profileError ?? 'Could not load your user profile from Supabase.'}
          </p>
          <div className="mt-5 flex justify-center">
            <Button variant="outline" size="sm" leftIcon={<LogOut className="h-4 w-4" />} onClick={() => void signOut()}>
              Sign Out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (profile.is_suspended) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas p-4">
        <Card padding="lg" className="max-w-md border-red-200 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="mt-3 text-lg font-extrabold text-brand-navy">
            Account Suspended
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Your Surplusly account is currently suspended. Contact{' '}
            <a href="mailto:support@surplusly.org" className="font-semibold text-brand-blue underline">
              support@surplusly.org
            </a>{' '}
            for review.
          </p>
          <div className="mt-5 flex justify-center">
            <Button variant="outline" size="sm" leftIcon={<LogOut className="h-4 w-4" />} onClick={() => void signOut()}>
              Sign Out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (allowedRoles) {
    const hasAccess = allowedRoles.some((allowed) => {
      if (allowed === 'admin') return profile.role === 'admin';
      if (allowed === 'donor') return hasDonorCapability(profile);
      if (allowed === 'receiver') return hasReceiverCapability(profile);
      return false;
    });

    if (!hasAccess) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  if (requireVerifiedOrg && !canAccessReceiverActions(profile, organization)) {
    return <Navigate to="/dashboard" state={{ verificationRequired: true }} replace />;
  }

  return <Outlet />;
};

export const GuestOnlyRoute: React.FC = () => {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas">
        <Loader2 className="h-5 w-5 animate-spin text-brand-blue" />
      </div>
    );
  }

  if (user && profile && !profile.is_suspended) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};
