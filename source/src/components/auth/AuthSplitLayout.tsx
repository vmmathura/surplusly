import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { SurpluslyLogo } from '@/components/brand/SurpluslyLogo';
import { useAuth } from '@/contexts/AuthContext';

interface AuthSplitLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export const AuthSplitLayout: React.FC<AuthSplitLayoutProps> = ({
  title,
  subtitle,
  children,
}) => {
  const { isConfigured, configError } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-canvas px-4 py-8 sm:px-6 lg:px-8">
      <div className="w-full max-w-5xl overflow-hidden rounded-hero border border-border-subtle bg-white shadow-card-hover">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Brand Showcase Panel (matches Reference Image #1) */}
          <div className="flex flex-col justify-between border-b border-border-subtle bg-surplusly-soft-panel p-8 sm:p-10 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-brand-blue"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Home
              </Link>
            </div>

            <div className="my-10 flex flex-col items-center text-center lg:my-0">
              <div className="rounded-3xl border border-border-subtle bg-[#F2F7FA] p-4 shadow-card">
                <SurpluslyLogo size="lg" />
              </div>

              <h2 className="mt-7 text-2xl font-extrabold tracking-tight text-brand-navy">
                Surplusly
              </h2>
              <p className="mt-1.5 text-[11px] font-bold tracking-[0.16em] text-brand-blue uppercase">
                EXTRA FOR YOU, ESSENTIAL FOR SOMEONE
              </p>
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
                A simple way to pass useful surplus on to people nearby who can put it to
                good use.
              </p>
            </div>

            <div className="hidden text-center text-[11px] text-muted lg:block">
              Food categories are always 100% free · 15 km verified org matching
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="p-6 sm:p-10 lg:col-span-7 lg:p-12">
            <div className="mx-auto max-w-md">
              <p className="text-[11px] font-bold tracking-[0.18em] text-brand-teal uppercase">
                WELCOME TO SURPLUSLY
              </p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
                {title}
              </h1>
              <p className="mt-1.5 text-sm text-muted">{subtitle}</p>

              {!isConfigured && configError && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-bold">Supabase Connection Required</p>
                    <p className="mt-0.5 leading-relaxed">{configError}</p>
                  </div>
                </div>
              )}

              <div className="mt-6">{children}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
