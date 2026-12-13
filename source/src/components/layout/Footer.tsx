import React from 'react';
import { Mail, MapPin, ShieldCheck } from 'lucide-react';
import { SurpluslyLogo } from '@/components/brand/SurpluslyLogo';

interface FooterProps {
  onOpenAccessNotice: (action: 'login' | 'register') => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenAccessNotice }) => {
  const scrollToSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer className="border-t border-border-subtle bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-5">
            <SurpluslyLogo size="md" showTagline />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
              A trusted peer-to-peer surplus exchange connecting households, bakeries,
              and businesses with verified local organizations within 15 km.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-brand-teal/20 bg-brand-mint-soft px-3.5 py-1.5 text-xs font-semibold text-[#007B68]">
              <ShieldCheck className="h-4 w-4" />
              Food, Bakery &amp; Packaged Food are always 100% Free
            </div>
          </div>

          {/* Navigation Links */}
          <div className="md:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-navy">
              Platform
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-muted">
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('home')}
                  className="transition-colors hover:text-brand-blue"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('about')}
                  className="transition-colors hover:text-brand-blue"
                >
                  About Surplusly
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('categories')}
                  className="transition-colors hover:text-brand-blue"
                >
                  9 Categories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('how-it-works')}
                  className="transition-colors hover:text-brand-blue"
                >
                  How It Works
                </button>
              </li>
            </ul>
          </div>

          {/* Access & Trust */}
          <div className="md:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-navy">
              Get Started
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-muted">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAccessNotice('register')}
                  className="transition-colors hover:text-brand-blue"
                >
                  Donate Surplus
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAccessNotice('register')}
                  className="transition-colors hover:text-brand-blue"
                >
                  Verify Organization
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection('trust')}
                  className="transition-colors hover:text-brand-blue"
                >
                  Trust &amp; Safety
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAccessNotice('login')}
                  className="transition-colors hover:text-brand-blue"
                >
                  Sign In
                </button>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div className="md:col-span-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-navy">
              Contact &amp; Support
            </h3>
            <ul className="mt-3.5 space-y-3 text-sm text-muted">
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
                <a
                  href="mailto:support@surplusly.org"
                  className="transition-colors hover:text-brand-blue"
                >
                  support@surplusly.org
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" />
                <span>15 km Hyperlocal Matching · Verified NGO Network</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border-subtle pt-6 text-xs text-muted sm:flex-row">
          <p>© {new Date().getFullYear()} Surplusly — Extra for You, Essential for Someone.</p>
          <p>Built for transparent food rescue &amp; responsible item redistribution.</p>
        </div>
      </div>
    </footer>
  );
};
