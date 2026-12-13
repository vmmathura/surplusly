import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { GuestOnlyRoute, ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { AuthProvider } from '@/contexts/AuthContext';
import { LandingPage } from '@/pages/LandingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { AdminPage } from '@/pages/app/AdminPage';
import { CharityContributionsPage } from '@/pages/app/CharityContributionsPage';
import { CollectionHistoryPage } from '@/pages/app/CollectionHistoryPage';
import { CreateDonationPage } from '@/pages/app/CreateDonationPage';
import { DashboardPage } from '@/pages/app/DashboardPage';
import { DonationDetailPage } from '@/pages/app/DonationDetailPage';
import { IncomingRequestsPage } from '@/pages/app/IncomingRequestsPage';
import { MyDonationsPage } from '@/pages/app/MyDonationsPage';
import { MyRequestsPage } from '@/pages/app/MyRequestsPage';
import { NearbyDonationsPage } from '@/pages/app/NearbyDonationsPage';
import { NotificationsPage } from '@/pages/app/NotificationsPage';
import { OrganizationStatusPage } from '@/pages/app/OrganizationStatusPage';
import { OrganizationVerificationPage } from '@/pages/app/OrganizationVerificationPage';
import { ProfilePage } from '@/pages/app/ProfilePage';
import { QrScannerPage } from '@/pages/app/QrScannerPage';
import { SettingsPage } from '@/pages/app/SettingsPage';
import { TransactionHistoryPage } from '@/pages/app/TransactionHistoryPage';
import { WalletPage } from '@/pages/app/WalletPage';
import { WithdrawalPage } from '@/pages/app/WithdrawalPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Landing */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
          </Route>

          {/* Guest-Only Auth Pages */}
          <Route element={<GuestOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Password Recovery Target */}
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Authenticated Routes (All Roles: Donor, Receiver, Admin) */}
          <Route element={<ProtectedRoute allowedRoles={['donor', 'receiver', 'admin']} />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/discover" element={<NearbyDonationsPage />} />
              <Route path="/discover/:id" element={<DonationDetailPage />} />
              <Route path="/collections" element={<CollectionHistoryPage />} />
              <Route path="/wallet" element={<WalletPage />} />
              <Route path="/wallet/transactions" element={<TransactionHistoryPage />} />
              <Route path="/wallet/withdraw" element={<WithdrawalPage />} />
              <Route path="/charity" element={<CharityContributionsPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          {/* Donor Donation Creation & Management Routes */}
          <Route element={<ProtectedRoute allowedRoles={['donor', 'admin']} />}>
            <Route element={<AppLayout />}>
              <Route path="/donate/new" element={<CreateDonationPage />} />
              <Route path="/donate/:id/edit" element={<CreateDonationPage />} />
              <Route path="/donations" element={<MyDonationsPage />} />
              <Route path="/requests/incoming" element={<IncomingRequestsPage />} />
            </Route>
          </Route>

          {/* Receiver Organization Verification & Requests Routes */}
          <Route element={<ProtectedRoute allowedRoles={['receiver']} />}>
            <Route element={<AppLayout />}>
              <Route path="/organization/verification" element={<OrganizationVerificationPage />} />
              <Route path="/organization/status" element={<OrganizationStatusPage />} />
              <Route path="/requests" element={<MyRequestsPage />} />
              <Route path="/pickup/scan" element={<QrScannerPage />} />
            </Route>
          </Route>

          {/* Admin-Only Routes */}
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route element={<AppLayout />}>
              <Route path="/admin" element={<AdminPage />} />
            </Route>
          </Route>

          <Route element={<PublicLayout />}>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
