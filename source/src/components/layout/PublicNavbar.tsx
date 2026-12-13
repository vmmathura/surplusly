import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Menu, X, LogIn, UserPlus } from 'lucide-react';
import { SurpluslyLogo } from '@/components/brand/SurpluslyLogo';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/contexts/AuthContext';

interface PublicNavbarProps {
  onOpenAccessNotice: (action: 'login' | 'register') => void;
}

const navItems = [
  { label: 'Home', sectionId: 'home' },
  { label: 'About', sectionId: 'about' },
  { label: 'How It Works', sectionId: 'how-it-works' },
  { label: 'Contact', sectionId: 'contact' },
] as const;

export const PublicNavbar: React.FC<PublicNavbarProps> = ({ onOpenAccessNotice }) => {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('home');
  const location = useLocation();
  const navigate = useNavigate();

  const handleNavClick = (sectionId: string) => {
    setActiveSection(sectionId);
    setMobileOpen(false);

    if (location.pathname !== '/') {
      navigate('/');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }

    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-white/95 shadow-nav backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
        <Link
          to="/"
          onClick={() => handleNavClick('home')}
          className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
        >
          <SurpluslyLogo size="sm" />
        </Link>

        {/* Desktop Pill Nav */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 md:flex lg:gap-1">
          {navItems.map((item) => {
            const isActive = location.pathname === '/' && activeSection === item.sectionId;
            return (
              <button
                key={item.sectionId}
                type="button"
                onClick={() => handleNavClick(item.sectionId)}
                className={`whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold transition-colors lg:px-4 lg:text-sm ${
                  isActive
                    ? 'bg-brand-blue-soft text-brand-blue'
                    : 'text-brand-navy hover:bg-surface-canvas hover:text-brand-blue'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden shrink-0 items-center gap-2 md:flex lg:gap-2.5">
          {user ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<LayoutDashboard className="h-3.5 w-3.5" />}
              onClick={() => navigate('/dashboard')}
            >
              Dashboard
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<LogIn className="h-3.5 w-3.5" />}
                onClick={() => onOpenAccessNotice('login')}
              >
                Login
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                onClick={() => onOpenAccessNotice('register')}
              >
                Register
              </Button>
            </>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-white text-brand-navy transition-colors hover:bg-surface-canvas md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-border-subtle bg-white px-4 pb-5 pt-3 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = location.pathname === '/' && activeSection === item.sectionId;
              return (
                <button
                  key={item.sectionId}
                  type="button"
                  onClick={() => handleNavClick(item.sectionId)}
                  className={`rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-blue-soft text-brand-blue'
                      : 'text-brand-navy hover:bg-surface-canvas'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-border-subtle pt-4">
            {user ? (
              <div className="col-span-2">
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  leftIcon={<LayoutDashboard className="h-4 w-4" />}
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/dashboard');
                  }}
                >
                  Dashboard
                </Button>
              </div>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="md"
                  fullWidth
                  leftIcon={<LogIn className="h-4 w-4" />}
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAccessNotice('login');
                  }}
                >
                  Login
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  leftIcon={<UserPlus className="h-4 w-4" />}
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAccessNotice('register');
                  }}
                >
                  Register
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
