import type {
  ActiveDashboardRole,
  OrganizationSummary,
  Profile,
} from '@/types/database';

/**
 * Determine whether a user holds Donor posting/management capability.
 * Preserves legacy single-role profiles where `can_donate` is undefined.
 */
export function hasDonorCapability(profile: Profile | null | undefined): boolean {
  if (!profile || profile.role === 'admin') return false;
  if (typeof profile.can_donate === 'boolean') return profile.can_donate;
  return profile.role === 'donor';
}

/**
 * Determine whether a user holds Receiver discovery/request capability.
 * Preserves legacy single-role profiles where `can_receive` is undefined.
 */
export function hasReceiverCapability(profile: Profile | null | undefined): boolean {
  if (!profile || profile.role === 'admin') return false;
  if (typeof profile.can_receive === 'boolean') return profile.can_receive;
  return profile.role === 'receiver';
}

/**
 * True when a non-admin account can switch between Donor and Receiver modes.
 */
export function isDualRoleUser(profile: Profile | null | undefined): boolean {
  return hasDonorCapability(profile) && hasReceiverCapability(profile);
}

/**
 * True when this receiver account represents an Organization Receiver that
 * must undergo Admin manual verification (`approved`) before claiming donations.
 * Legacy `role === 'receiver'` profiles without `receiver_type` set default to
 * requiring organization verification so existing Stage 5 gates stay strict.
 */
export function isOrganizationReceiver(
  profile: Profile | null | undefined,
  organization?: OrganizationSummary | null
): boolean {
  if (!profile || profile.role === 'admin') return false;
  if (!hasReceiverCapability(profile)) return false;

  if (profile.receiver_type === 'organization') return true;
  if (profile.receiver_type === 'individual') return Boolean(organization);

  // Legacy fallback: users signed up with base role 'receiver' require org verification
  return profile.role === 'receiver';
}

/**
 * True when the user can submit donation requests or verify QR pickups
 * (either an Individual Receiver / Dual-role Donor acting as Receiver without
 * an unapproved organization, OR a verified Organization Receiver).
 */
export function canAccessReceiverActions(
  profile: Profile | null | undefined,
  organization?: OrganizationSummary | null
): boolean {
  if (!hasReceiverCapability(profile)) return false;
  if (isOrganizationReceiver(profile, organization)) {
    return organization?.verification_status === 'approved';
  }
  return true;
}

/**
 * Resolve which non-admin dashboard experience should render (`donor` vs `receiver`).
 */
export function getEffectiveDashboardMode(
  profile: Profile | null | undefined
): ActiveDashboardRole {
  if (!profile) return 'donor';

  const canDonate = hasDonorCapability(profile);
  const canReceive = hasReceiverCapability(profile);

  if (canDonate && canReceive) {
    return profile.active_role === 'receiver' ? 'receiver' : 'donor';
  }
  if (canReceive) return 'receiver';
  return 'donor';
}
