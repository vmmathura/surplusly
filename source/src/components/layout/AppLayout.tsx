import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Bell,
  Building2,
  ClipboardList,
  Clock,
  Compass,
  HandHeart,
  HeartHandshake,
  History,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  QrCode,
  Settings,
  ShieldCheck,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { AppNavbar } from './AppNavbar';
import { WorkspaceLayout } from './WorkspaceLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { useAuth } from '@/contexts/AuthContext';
import {
  getEffectiveDashboardMode,
  hasDonorCapability,
  hasReceiverCapability,
  isDualRoleUser,
  isOrganizationReceiver,
} from '@/lib/roleUtils';
import { getOrgStatusPresentation } from '@/lib/validation/organizationSchemas';

export const AppLayout: React.FC = () => {
  const { profile, organization, signOut, switchActiveRole } = useAuth();
  const navigate = useNavigate();

  const canDonate = hasDonorCapability(profile) || profile?.role === 'admin';
  const canReceive = hasReceiverCapability(profile);
  const orgReceiver = isOrganizationReceiver(profile, organization);
  const dualRole = isDualRoleUser(profile);
  const effectiveMode = getEffectiveDashboardMode(profile);

  const initial = (profile?.full_name || profile?.email || 'S').charAt(0).toUpperCase();

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const sidebar = (
    <div className="space-y-4">
      <Card padding="md">
        <div className="flex items-center gap-3">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.full_name || 'User avatar'}
              className="h-11 w-11 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-cerulean text-sm font-bold text-white">
              {initial}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-brand-navy">
              {profile?.full_name || 'Surplusly Member'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge variant={profile?.role === 'admin' ? 'navy' : 'blue'}>
                {profile?.role === 'admin'
                  ? 'admin'
                  : dualRole
                    ? 'dual role'
                    : orgReceiver
                      ? 'org receiver'
                      : canReceive && !canDonate
                        ? 'individual'
                        : 'donor'}
              </Badge>
              {orgReceiver && (
                <Badge
                  variant={getOrgStatusPresentation(organization?.verification_status).badgeVariant}
                >
                  {getOrgStatusPresentation(organization?.verification_status).label}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {dualRole && (
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-border-subtle bg-surface-canvas p-1">
            <button
              type="button"
              onClick={() => void switchActiveRole('donor')}
              className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                effectiveMode === 'donor'
                  ? 'bg-brand-blue text-white'
                  : 'text-brand-navy hover:text-brand-blue'
              }`}
            >
              Donor View
            </button>
            <button
              type="button"
              onClick={() => void switchActiveRole('receiver')}
              className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                effectiveMode === 'receiver'
                  ? 'bg-brand-teal text-white'
                  : 'text-brand-navy hover:text-brand-teal'
              }`}
            >
              Receiver View
            </button>
          </div>
        )}

        <nav aria-label="Sidebar navigation" className="mt-5 space-y-1">
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas'
              }`
            }
          >
            <LayoutDashboard className="h-4 w-4" />
            {profile?.role === 'admin'
              ? 'Admin Dashboard'
              : effectiveMode === 'receiver'
                ? 'Receiver Dashboard'
                : 'Donor Dashboard'}
          </NavLink>

          <NavLink
            to="/profile"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas'
              }`
            }
          >
            <UserIcon className="h-4 w-4" />
            My Profile
          </NavLink>

          {canDonate && (
            <>
              <NavLink
                to="/donate/new"
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas'
                  }`
                }
              >
                <PlusCircle className="h-4 w-4" />
                Create Donation
              </NavLink>
              <NavLink
                to="/donations"
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas'
                  }`
                }
              >
                <HandHeart className="h-4 w-4" />
                My Donations
              </NavLink>
              <NavLink
                to="/requests/incoming"
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas'
                  }`
                }
              >
                <ClipboardList className="h-4 w-4" />
                Incoming Requests
              </NavLink>
            </>
          )}

          <NavLink
            to="/discover"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas'
              }`
            }
          >
            <Compass className="h-4 w-4" />
            Nearby Donations
          </NavLink>

          {orgReceiver && (
            <>
              <NavLink
                to="/organization/verification"
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas'
                  }`
                }
              >
                <span className="flex items-center gap-2.5">
                  <Building2 className="h-4 w-4" />
                  Org Verification
                </span>
                <Badge
                  variant={
                    getOrgStatusPresentation(organization?.verification_status).badgeVariant
                  }
                >
                  {getOrgStatusPresentation(organization?.verification_status).label}
                </Badge>
              </NavLink>

              <NavLink
                to="/organization/status"
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas'
                  }`
                }
              >
                <Clock className="h-4 w-4" />
                Verification Status
              </NavLink>
            </>
          )}

          {canReceive && (
            <>
              <NavLink
                to="/requests"
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas'
                  }`
                }
              >
                <ClipboardList className="h-4 w-4" />
                My Requests
              </NavLink>
              <NavLink
                to="/pickup/scan"
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas'
                  }`
                }
              >
                <QrCode className="h-4 w-4" />
                Scan Pickup QR
              </NavLink>
            </>
          )}

          <NavLink
            to="/collections"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas'
              }`
            }
          >
            <History className="h-4 w-4" />
            Collection History
          </NavLink>

          <NavLink
            to="/wallet"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas'
              }`
            }
          >
            <Wallet className="h-4 w-4" />
            Wallet &amp; Payouts
          </NavLink>

          <NavLink
            to="/charity"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas'
              }`
            }
          >
            <HeartHandshake className="h-4 w-4" />
            Charity Contributions
          </NavLink>

          <NavLink
            to="/notifications"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas'
              }`
            }
          >
            <Bell className="h-4 w-4" />
            Notifications
          </NavLink>

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas'
              }`
            }
          >
            <Settings className="h-4 w-4" />
            Account Settings
          </NavLink>

          {profile?.role === 'admin' && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-brand-navy text-white'
                    : 'text-brand-navy hover:bg-surface-canvas'
                }`
              }
            >
              <ShieldCheck className="h-4 w-4" />
              Admin Console
            </NavLink>
          )}
        </nav>

        <div className="mt-5 border-t border-border-subtle pt-4">
          <Button
            variant="outline"
            size="sm"
            fullWidth
            leftIcon={<LogOut className="h-3.5 w-3.5" />}
            onClick={() => void handleLogout()}
          >
            Logout
          </Button>
        </div>
      </Card>

      <Card variant="mint" padding="md" className="text-center">
        <BadgeCheck className="mx-auto h-7 w-7 text-brand-blue" />
        <p className="mt-2 text-sm font-extrabold text-brand-navy">
          Your Trust, Our Priority
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Role-based security and Row Level Security keep donor and organization records safe.
        </p>
      </Card>
    </div>
  );

  return (
    <NotificationProvider>
      <WorkspaceLayout header={<AppNavbar />} sidebar={sidebar}>
        <Outlet />
      </WorkspaceLayout>
    </NotificationProvider>
  );
};
