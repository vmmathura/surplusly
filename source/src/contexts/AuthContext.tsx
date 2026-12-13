import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase, supabaseConfigError } from '@/lib/supabase';
import type {
  AccountSignupType,
  ActiveDashboardRole,
  OrganizationSummary,
  Profile,
  ProfileUpdateInput,
  PublicSignupRole,
} from '@/types/database';

export interface SignupOrganizationDetails {
  name: string;
  orgType: string;
  registrationNumber?: string;
  authorizedPerson: string;
  officialEmail: string;
  phone: string;
  address: string;
  city: string;
  state?: string;
  pincode: string;
  description: string;
}

interface SignUpParams {
  fullName: string;
  email: string;
  password: string;
  role: PublicSignupRole;
  accountType?: AccountSignupType;
  enableDualRole?: boolean;
  organization?: SignupOrganizationDetails;
}

interface AuthActionResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  organization: OrganizationSummary | null;
  loading: boolean;
  profileError: string | null;
  isConfigured: boolean;
  configError: string | null;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (params: SignUpParams) => Promise<AuthActionResult>;
  signInWithGoogle: (roleIntent?: PublicSignupRole) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  updateProfile: (patch: ProfileUpdateInput) => Promise<AuthActionResult>;
  uploadAvatar: (file: File) => Promise<AuthActionResult & { avatarUrl?: string }>;
  switchActiveRole: (nextRole: ActiveDashboardRole) => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [organization, setOrganization] = useState<OrganizationSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadProfileAndOrg = useCallback(async (authUser: User | null) => {
    if (!supabase || !authUser) {
      setProfile(null);
      setOrganization(null);
      setProfileError(null);
      return;
    }

    setProfileError(null);
    const { data: profileRow, error: profErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profErr) {
      setProfileError(profErr.message);
      setProfile(null);
      setOrganization(null);
      return;
    }

    if (!profileRow) {
      setProfileError(
        'User profile record was not found. Ensure the database schema migration has been applied.'
      );
      setProfile(null);
      setOrganization(null);
      return;
    }

    setProfile(profileRow);

    if (
      profileRow.role === 'receiver' ||
      profileRow.receiver_type === 'organization' ||
      profileRow.can_receive === true
    ) {
      const { data: orgRow } = await supabase
        .from('organizations')
        .select(
          'id, owner_id, name, org_type, registration_number, verification_status, rejection_reason, submitted_at, reviewed_at, verified_at, updated_at'
        )
        .eq('owner_id', authUser.id)
        .maybeSingle();

      setOrganization(orgRow ?? null);
    } else {
      setOrganization(null);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!active) return;
        if (error) {
          setProfileError(error.message);
          setLoading(false);
          return;
        }
        setSession(data.session);
        setUser(data.session?.user ?? null);
        await loadProfileAndOrg(data.session?.user ?? null);
        if (active) setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setProfileError(err instanceof Error ? err.message : 'Failed to restore session.');
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void loadProfileAndOrg(nextSession?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadProfileAndOrg]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) return { error: supabaseConfigError };
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { error: error.message };
      await loadProfileAndOrg(data.user);
      return { error: null };
    },
    [loadProfileAndOrg]
  );

  const signUpWithEmail = useCallback(
    async ({
      fullName,
      email,
      password,
      role,
      accountType,
      enableDualRole,
      organization: orgDetails,
    }: SignUpParams): Promise<AuthActionResult> => {
      if (!supabase) return { error: supabaseConfigError };
      const safeRole: PublicSignupRole = role === 'receiver' ? 'receiver' : 'donor';
      const resolvedAccountType: AccountSignupType =
        accountType ??
        (enableDualRole
          ? 'both'
          : safeRole === 'receiver'
            ? 'organization_receiver'
            : 'donor');
      const receiverType =
        resolvedAccountType === 'organization_receiver' ? 'organization' : 'individual';
      const canDonate =
        resolvedAccountType === 'donor' ||
        resolvedAccountType === 'both' ||
        Boolean(enableDualRole);
      const canReceive = resolvedAccountType !== 'donor' || Boolean(enableDualRole);

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
          data: {
            full_name: fullName,
            role: safeRole,
            account_type: resolvedAccountType,
            receiver_type: receiverType,
            can_donate: canDonate,
            can_receive: canReceive,
            active_role: safeRole,
            ...(orgDetails
              ? {
                  org_name: orgDetails.name,
                  org_type: orgDetails.orgType,
                  org_registration_number: orgDetails.registrationNumber ?? '',
                  org_authorized_person: orgDetails.authorizedPerson,
                  org_official_email: orgDetails.officialEmail,
                  org_phone: orgDetails.phone,
                  org_address: orgDetails.address,
                  org_city: orgDetails.city,
                  org_state: orgDetails.state ?? '',
                  org_pincode: orgDetails.pincode,
                  org_description: orgDetails.description,
                }
              : {}),
          },
        },
      });

      if (error) return { error: error.message };

      const requiresEmailConfirmation = !data.session;
      if (data.session?.user) {
        await loadProfileAndOrg(data.session.user);
      }

      return { error: null, requiresEmailConfirmation };
    },
    [loadProfileAndOrg]
  );

  const signInWithGoogle = useCallback(
    async (roleIntent?: PublicSignupRole): Promise<AuthActionResult> => {
      if (!supabase) return { error: supabaseConfigError };
      const redirectUrl = new URL(`${window.location.origin}/dashboard`);
      if (roleIntent) {
        redirectUrl.searchParams.set('role_intent', roleIntent);
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl.toString(),
        },
      });
      if (error) return { error: error.message };
      return { error: null };
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    if (!supabase) return { error: supabaseConfigError };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { error: error.message };
    return { error: null };
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthActionResult> => {
    if (!supabase) return { error: supabaseConfigError };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };
    return { error: null };
  }, []);

  const updateProfile = useCallback(
    async (patch: ProfileUpdateInput): Promise<AuthActionResult> => {
      if (!supabase) return { error: supabaseConfigError };
      if (!user) return { error: 'You must be signed in to update your profile.' };

      const { error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', user.id);

      if (error) return { error: error.message };
      await loadProfileAndOrg(user);
      return { error: null };
    },
    [loadProfileAndOrg, user]
  );

  const uploadAvatar = useCallback(
    async (file: File): Promise<AuthActionResult & { avatarUrl?: string }> => {
      if (!supabase) return { error: supabaseConfigError };
      if (!user) return { error: 'You must be signed in to upload an avatar.' };
      if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
        return { error: 'Please upload a PNG, JPG, or WEBP image.' };
      }
      if (file.size > MAX_AVATAR_BYTES) {
        return { error: 'Avatar image must be 2 MB or smaller.' };
      }

      const ext = file.name.split('.').pop()?.toLowerCase() ?? 'png';
      const filePath = `${user.id}/avatar-${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true, contentType: file.type });

      if (uploadErr) return { error: uploadErr.message };

      const { data: publicUrlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const avatarUrl = publicUrlData.publicUrl;
      const updateResult = await updateProfile({ avatar_url: avatarUrl });
      if (updateResult.error) return updateResult;

      return { error: null, avatarUrl };
    },
    [updateProfile, user]
  );

  const switchActiveRole = useCallback(
    async (nextRole: ActiveDashboardRole): Promise<AuthActionResult> => {
      if (!supabase) return { error: supabaseConfigError };
      if (!user || !profile) {
        return { error: 'You must be signed in to switch roles.' };
      }
      if (profile.role === 'admin') {
        return { error: 'Admin accounts cannot switch to Donor/Receiver mode.' };
      }

      const { data, error } = await supabase.rpc('switch_active_role', {
        p_active_role: nextRole,
      });

      if (error) {
        return { error: error.message };
      }

      if (data) {
        setProfile(data);
      } else {
        setProfile((prev) => (prev ? { ...prev, active_role: nextRole } : prev));
      }

      return { error: null };
    },
    [profile, user]
  );

  const refreshProfile = useCallback(async () => {
    await loadProfileAndOrg(user);
  }, [loadProfileAndOrg, user]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setOrganization(null);
    setProfileError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      organization,
      loading,
      profileError,
      isConfigured: isSupabaseConfigured,
      configError: supabaseConfigError,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      sendPasswordReset,
      updatePassword,
      updateProfile,
      uploadAvatar,
      switchActiveRole,
      refreshProfile,
      signOut,
    }),
    [
      loading,
      organization,
      profile,
      profileError,
      refreshProfile,
      session,
      signInWithEmail,
      signInWithGoogle,
      signOut,
      signUpWithEmail,
      sendPasswordReset,
      switchActiveRole,
      updatePassword,
      updateProfile,
      uploadAvatar,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
};
