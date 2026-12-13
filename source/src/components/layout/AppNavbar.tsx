import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  ChevronDown,
  ClipboardList,
  Compass,
  HandHeart,
  HeartHandshake,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  PlusCircle,
  QrCode,
  Settings,
  ShieldCheck,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { SurpluslyLogo } from '@/components/brand/SurpluslyLogo';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { Badge } from '@/components/ui/Badge';
import { useAuth } from '@/contexts/AuthContext';
import {
  getEffectiveDashboardMode,
  hasDonorCapability,
  hasReceiverCapability,
  isDualRoleUser,
  isOrganizationReceiver,
} from '@/lib/roleUtils';
import { getOrgStatusPresentation } from '@/lib/validation/organizationSchemas';

const roleLabels = {
  donor: 'Donor',
  receiver: 'Receiver',
  admin: 'Admin',
} as const;

export const AppNavbar: React.FC = () => {
  const { profile, organization, signOut, switchActiveRole } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const canDonate = hasDonorCapability(profile) || profile?.role === 'admin';
  const canReceive = hasReceiverCapability(profile);
  const orgReceiver = isOrganizationReceiver(profile, organization);
  const dualRole = isDualRoleUser(profile);
  const effectiveMode = getEffectiveDashboardMode(profile);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const initial = (profile?.full_name || profile?.email || 'S').charAt(0).toUpperCase();

  const handleLogout = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-white/95 shadow-nav backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
        <Link to="/dashboard" className="rounded-xl">
          <SurpluslyLogo size="sm" />
        </Link>

        {/* Authenticated Pill Navigation */}
        <nav
          aria-label="Workspace navigation"
          className="hidden max-w-2xl items-center gap-1 overflow-x-auto lg:flex"
        >
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
              }`
            }
          >
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </NavLink>

          {canDonate && (
            <>
              <NavLink
                to="/donate/new"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
                  }`
                }
              >
                <PlusCircle className="h-4 w-4" />
                Donate
              </NavLink>
              <NavLink
                to="/requests/incoming"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
                  }`
                }
              >
                <ClipboardList className="h-4 w-4" />
                Incoming
              </NavLink>
            </>
          )}

          <NavLink
            to="/discover"
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
              }`
            }
          >
            <Compass className="h-4 w-4" />
            Discover
          </NavLink>

          {canReceive && (
            <>
              <NavLink
                to="/requests"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
                  }`
                }
              >
                <ClipboardList className="h-4 w-4" />
                My Requests
              </NavLink>
              <NavLink
                to="/pickup/scan"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
                  }`
                }
              >
                <QrCode className="h-4 w-4" />
                Scan QR
              </NavLink>
            </>
          )}

          <NavLink
            to="/wallet"
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
              }`
            }
          >
            <Wallet className="h-4 w-4" />
            Wallet
          </NavLink>

          <NavLink
            to="/charity"
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-blue-soft text-brand-blue'
                  : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
              }`
            }
          >
            <HeartHandshake className="h-4 w-4" />
            Charity
          </NavLink>

          {profile?.role === 'admin' && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-brand-navy text-white'
                    : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
                }`
              }
            >
              <ShieldCheck className="h-4 w-4" />
              Admin
            </NavLink>
          )}
        </nav>

        {/* Right Status + Bell + Avatar Dropdown */}
        <div className="flex items-center gap-2.5">
          {profile?.default_city && (
            <span className="hidden items-center gap-1.5 rounded-full border border-border-subtle bg-surface-canvas px-3 py-1.5 text-xs font-semibold text-brand-navy sm:inline-flex">
              <MapPin className="h-3.5 w-3.5 text-brand-blue" />
              {profile.default_city}
            </span>
          )}

          <NotificationBell />

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label="Open account menu"
              className="flex items-center gap-2 rounded-full border border-border-subtle bg-white p-1 pr-2.5 transition-colors hover:bg-surface-canvas"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name || 'User avatar'}
                  className="h-8 w-8 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-cerulean text-xs font-bold text-white">
                  {initial}
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 text-muted" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-border-subtle bg-white p-2 shadow-card-hover">
                <div className="border-b border-border-subtle px-3 py-2.5">
                  <p className="truncate text-sm font-bold text-brand-navy">
                    {profile?.full_name || 'Surplusly Member'}
                  </p>
                  <p className="truncate text-xs text-muted">{profile?.email}</p>
                  {profile && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge variant={profile.role === 'admin' ? 'navy' : 'blue'}>
                        {dualRole
                          ? `Dual Role · ${effectiveMode === 'donor' ? 'Donor' : 'Receiver'}`
                          : orgReceiver
                            ? 'Receiver Organization'
                            : canReceive && !canDonate
                              ? 'Individual Receiver'
                              : roleLabels[profile.role]}
                      </Badge>
                      {orgReceiver && (
                        <Badge
                          variant={
                            getOrgStatusPresentation(organization?.verification_status)
                              .badgeVariant
                          }
                        >
                          {getOrgStatusPresentation(organization?.verification_status).label}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>

                <div className="py-1">
                  {dualRole && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = effectiveMode === 'donor' ? 'receiver' : 'donor';
                        void switchActiveRole(next);
                        setMenuOpen(false);
                        navigate('/dashboard');
                      }}
                      className="mb-1 flex w-full items-center justify-between rounded-xl bg-brand-blue-soft/60 px-3 py-2 text-left text-xs font-bold text-brand-blue hover:bg-brand-blue-soft"
                    >
                      <span>
                        Switch to {effectiveMode === 'donor' ? 'Receiver' : 'Donor'} Mode
                      </span>
                      <span className="text-[10px] uppercase">Switch</span>
                    </button>
                  )}
                  <Link
                    to="/dashboard"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                  >
                    <LayoutDashboard className="h-4 w-4 text-muted" />
                    Dashboard
                  </Link>
                  <Link
                    to="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                  >
                    <UserIcon className="h-4 w-4 text-muted" />
                    My Profile
                  </Link>
                  {canDonate && (
                    <Link
                      to="/donations"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                    >
                      <HandHeart className="h-4 w-4 text-muted" />
                      My Donations
                    </Link>
                  )}
                  {canReceive && (
                    <Link
                      to="/requests"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                    >
                      <ClipboardList className="h-4 w-4 text-muted" />
                      My Requests
                    </Link>
                  )}
                  <Link
                    to="/collections"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                  >
                    <History className="h-4 w-4 text-muted" />
                    Collection History
                  </Link>
                  {orgReceiver && (
                    <Link
                      to="/organization/verification"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                    >
                      <span className="flex items-center gap-2.5">
                        <Building2 className="h-4 w-4 text-muted" />
                        Org Verification
                      </span>
                      <Badge
                        variant={
                          getOrgStatusPresentation(organization?.verification_status)
                            .badgeVariant
                        }
                      >
                        {getOrgStatusPresentation(organization?.verification_status).label}
                      </Badge>
                    </Link>
                  )}
                  <Link
                    to="/notifications"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                  >
                    <Bell className="h-4 w-4 text-muted" />
                    Notifications
                  </Link>
                  <Link
                    to="/settings"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                  >
                    <Settings className="h-4 w-4 text-muted" />
                    Settings
                  </Link>
                  {profile?.role === 'admin' && (
                    <Link
                      to="/admin"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-brand-navy hover:bg-surface-canvas"
                    >
                      <ShieldCheck className="h-4 w-4 text-brand-teal" />
                      Admin Directory
                    </Link>
                  )}
                </div>

                <div className="border-t border-border-subtle pt-1">
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
