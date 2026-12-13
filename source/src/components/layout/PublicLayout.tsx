import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { PublicNavbar } from './PublicNavbar';
import { Footer } from './Footer';
import { useAuth } from '@/contexts/AuthContext';

export interface PublicLayoutContext {
  openAccessNotice: (action: 'login' | 'register') => void;
}

export const PublicLayout: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleAuthAction = (action: 'login' | 'register') => {
    if (user) {
      navigate('/dashboard');
      return;
    }
    navigate(action === 'register' ? '/register' : '/login');
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface-canvas text-brand-navy">
      <PublicNavbar onOpenAccessNotice={handleAuthAction} />

      <main className="flex-1">
        <Outlet context={{ openAccessNotice: handleAuthAction } satisfies PublicLayoutContext} />
      </main>

      <Footer onOpenAccessNotice={handleAuthAction} />
    </div>
  );
};
