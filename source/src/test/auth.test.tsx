import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  loginSchema,
  profileUpdateSchema,
  registerSchema,
} from '@/lib/validation/authSchemas';
import { GuestOnlyRoute, ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import type { OrganizationSummary, Profile } from '@/types/database';

const mockUseAuth = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'user-1',
    full_name: 'Aishwarya S.D',
    email: 'aishwarya@example.com',
    phone: '+91 98765 43210',
    phone_verified: true,
    role: 'donor',
    avatar_url: null,
    bio: null,
    default_city: 'Coimbatore',
    default_lat: null,
    default_lng: null,
    discovery_radius_km: 15,
    notification_preferences: {
      nearby_matches: true,
      request_updates: true,
      expiry_alerts: true,
      wallet_updates: true,
      email_digest: false,
    },
    trust_score: 60,
    is_suspended: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeAuthState(overrides: Record<string, unknown> = {}) {
  return {
    session: null,
    user: null,
    profile: null,
    organization: null,
    loading: false,
    profileError: null,
    isConfigured: true,
    configError: null,
    signInWithEmail: vi.fn().mockResolvedValue({ error: null }),
    signUpWithEmail: vi.fn().mockResolvedValue({ error: null }),
    signInWithGoogle: vi.fn().mockResolvedValue({ error: null }),
    sendPasswordReset: vi.fn().mockResolvedValue({ error: null }),
    updatePassword: vi.fn().mockResolvedValue({ error: null }),
    updateProfile: vi.fn().mockResolvedValue({ error: null }),
    uploadAvatar: vi.fn().mockResolvedValue({ error: null }),
    refreshProfile: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('Auth & Profile Validation Schemas', () => {
  it('validates login credentials', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'Password1' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'bad-email', password: '123' }).success).toBe(false);
  });

  it('allows only donor or receiver during public signup and rejects admin escalation', () => {
    const validDonor = registerSchema.safeParse({
      fullName: 'Aishwarya S.D',
      email: 'donor@example.com',
      role: 'donor',
      password: 'Password1',
      confirmPassword: 'Password1',
    });
    expect(validDonor.success).toBe(true);

    const adminEscalation = registerSchema.safeParse({
      fullName: 'Attacker',
      email: 'admin@example.com',
      role: 'admin',
      password: 'Password1',
      confirmPassword: 'Password1',
    });
    expect(adminEscalation.success).toBe(false);
  });

  it('rejects mismatched passwords and weak passwords on registration', () => {
    const mismatch = registerSchema.safeParse({
      fullName: 'Test User',
      email: 'test@example.com',
      role: 'receiver',
      password: 'Password1',
      confirmPassword: 'Password2',
    });
    expect(mismatch.success).toBe(false);

    const weak = registerSchema.safeParse({
      fullName: 'Test User',
      email: 'test@example.com',
      role: 'receiver',
      password: 'password',
      confirmPassword: 'password',
    });
    expect(weak.success).toBe(false);
  });

  it('validates profile update radius and phone constraints', () => {
    expect(
      profileUpdateSchema.safeParse({
        full_name: 'Revathi S',
        phone: '+91 98765 43210',
        default_city: 'Coimbatore',
        bio: 'Shelter coordinator',
        discovery_radius_km: 15,
      }).success
    ).toBe(true);

    expect(
      profileUpdateSchema.safeParse({
        full_name: 'Revathi S',
        phone: 'invalid-phone!!',
        default_city: 'Coimbatore',
        bio: '',
        discovery_radius_km: 500,
      }).success
    ).toBe(false);
  });
});

describe('ProtectedRoute & GuestOnlyRoute RBAC Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects unauthenticated users to /login', () => {
    mockUseAuth.mockReturnValue(makeAuthState());
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route element={<ProtectedRoute allowedRoles={['donor', 'receiver', 'admin']} />}>
            <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('blocks suspended users cleanly', () => {
    mockUseAuth.mockReturnValue(
      makeAuthState({
        user: { id: 'user-1' },
        profile: makeProfile({ is_suspended: true }),
      })
    );
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={['donor']} />}>
            <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Account Suspended')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard Screen')).not.toBeInTheDocument();
  });

  it('prevents donor from accessing admin routes and allows admin', () => {
    mockUseAuth.mockReturnValue(
      makeAuthState({
        user: { id: 'user-1' },
        profile: makeProfile({ role: 'donor' }),
      })
    );
    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/dashboard" element={<div>User Dashboard</div>} />
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin" element={<div>Admin Console</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('User Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Admin Console')).not.toBeInTheDocument();
    unmount();

    mockUseAuth.mockReturnValue(
      makeAuthState({
        user: { id: 'admin-1' },
        profile: makeProfile({ id: 'admin-1', role: 'admin' }),
      })
    );
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/dashboard" element={<div>User Dashboard</div>} />
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin" element={<div>Admin Console</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Admin Console')).toBeInTheDocument();
  });

  it('enforces organization verification gate for restricted receiver routes', () => {
    const pendingOrg: OrganizationSummary = {
      id: 'org-1',
      owner_id: 'rec-1',
      name: 'Shelter Home',
      org_type: 'Shelter Home',
      registration_number: 'TN/2025/04789',
      verification_status: 'pending',
      rejection_reason: null,
      submitted_at: '2026-01-01T00:00:00Z',
      reviewed_at: null,
      verified_at: null,
      updated_at: '2026-01-01T00:00:00Z',
    };

    mockUseAuth.mockReturnValue(
      makeAuthState({
        user: { id: 'rec-1' },
        profile: makeProfile({ id: 'rec-1', role: 'receiver' }),
        organization: pendingOrg,
      })
    );

    render(
      <MemoryRouter initialEntries={['/claim']}>
        <Routes>
          <Route path="/dashboard" element={<div>Dashboard Gate</div>} />
          <Route element={<ProtectedRoute allowedRoles={['receiver']} requireVerifiedOrg />}>
            <Route path="/claim" element={<div>Verified Receiver Claim</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Dashboard Gate')).toBeInTheDocument();
    expect(screen.queryByText('Verified Receiver Claim')).not.toBeInTheDocument();
  });

  it('redirects authenticated users away from guest-only /login', () => {
    mockUseAuth.mockReturnValue(
      makeAuthState({
        user: { id: 'user-1' },
        profile: makeProfile(),
      })
    );
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route element={<GuestOnlyRoute />}>
            <Route path="/login" element={<div>Login Page</div>} />
          </Route>
          <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Dashboard Screen')).toBeInTheDocument();
  });
});

describe('Auth Pages UI & Validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue(makeAuthState());
  });

  it('renders split-screen LoginPage with password visibility toggle and validation', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Sign in to continue')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();

    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput.type).toBe('text');

    fireEvent.click(screen.getByRole('button', { name: 'Sign in with email' }));
    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument();
  });

  it('renders RegisterPage with Donor & Receiver Org roles and no Admin option', () => {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Create an account')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Donor/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Receiver Org/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Admin/i })).not.toBeInTheDocument();
  });
});
