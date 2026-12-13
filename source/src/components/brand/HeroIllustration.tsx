import React from 'react';
import { CheckCircle2, MapPin, QrCode, ShieldCheck } from 'lucide-react';

export const HeroIllustration: React.FC = () => {
  return (
    <div className="relative mx-auto w-full max-w-[480px] select-none">
      {/* Ambient soft radial highlight */}
      <div
        className="pointer-events-none absolute -inset-4 rounded-full bg-gradient-to-tr from-brand-blue/10 via-transparent to-brand-teal/15 blur-2xl"
        aria-hidden="true"
      />

      {/* Handwritten accent matching reference banner */}
      <div className="relative mb-2 flex justify-end pr-2 sm:pr-6">
        <div className="inline-flex -rotate-3 flex-col items-center text-brand-navy">
          <span className="font-script text-2xl font-bold leading-tight sm:text-3xl">
            Together for a
          </span>
          <span className="font-script text-2xl font-bold leading-tight text-brand-blue sm:text-3xl">
            Better Tomorrow
          </span>
          <svg
            viewBox="0 0 120 14"
            className="mt-0.5 h-3 w-28 text-brand-teal"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 9C36 2 84 2 116 8"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* Branded Surplusly Box Scene */}
      <div className="relative overflow-hidden rounded-3xl border border-white/80 bg-white/75 p-5 shadow-card backdrop-blur-sm sm:p-6">
        <div className="grid grid-cols-12 items-center gap-4">
          {/* Illustrated Donation Crate SVG */}
          <div className="col-span-12 sm:col-span-7">
            <svg
              viewBox="0 0 300 220"
              className="h-auto w-full drop-shadow-sm"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              role="img"
              aria-label="Surplusly donation box filled with fresh bread, produce, books, and essentials"
            >
              {/* Geometric teal circulation accents behind box */}
              <circle cx="42" cy="176" r="18" fill="#CCFBF1" />
              <circle cx="256" cy="172" r="20" fill="#E0F2FE" />
              {/* Fresh baguette & bread */}
              <ellipse cx="195" cy="78" rx="46" ry="18" transform="rotate(-28 195 78)" fill="#D99B52" />
              <path d="M174 74L185 83M191 65L202 74M208 56L218 65" stroke="#F4D3A1" strokeWidth="3" strokeLinecap="round" />
              {/* Apples & citrus */}
              <circle cx="96" cy="84" r="22" fill="#E53935" />
              <path d="M96 62C98 55 104 52 108 54" stroke="#43A047" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="136" cy="90" r="20" fill="#FB8C00" />
              {/* Packaged bottle */}
              <rect x="218" y="42" width="26" height="58" rx="9" fill="#90CAF9" stroke="#42A5F5" strokeWidth="2" />
              <rect x="225" y="34" width="12" height="9" rx="2" fill="#0277BD" />
              <rect x="220" y="64" width="22" height="16" rx="3" fill="#FFFFFF" opacity="0.85" />
              {/* Books / Notebook stack */}
              <rect x="64" y="64" width="38" height="44" rx="4" transform="rotate(-10 64 64)" fill="#1E88E5" />
              <rect x="70" y="68" width="28" height="8" rx="2" transform="rotate(-10 70 68)" fill="#E3F2FD" />

              {/* Cardboard Box Body */}
              <path d="M46 100L254 100L244 198C243 204 238 208 232 208H68C62 208 57 204 56 198L46 100Z" fill="#DFB27D" />
              <path d="M46 100L254 100L250 116H50L46 100Z" fill="#C9965B" />
              {/* Box Side Flap */}
              <path d="M46 100L26 116L48 128L54 106L46 100Z" fill="#E9C496" />
              <path d="M254 100L274 116L252 128L246 106L254 100Z" fill="#E9C496" />
              {/* Box Branding Badge (Exact Original Surplusly Logo) */}
              <rect x="94" y="124" width="112" height="66" rx="12" fill="#F2F7FA" opacity="0.98" />
              <image
                href="/surplusly-logo.jpg"
                x="98"
                y="128"
                width="104"
                height="58"
                preserveAspectRatio="xMidYMid meet"
              />
            </svg>
          </div>

          {/* Live Feature Highlights Stack */}
          <div className="col-span-12 space-y-2.5 sm:col-span-5">
            <div className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-white p-2.5 shadow-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-mint-soft text-brand-teal">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-brand-navy">Food Always Free</p>
                <p className="text-[11px] text-muted">Fresh, Bakery &amp; Packaged</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-white p-2.5 shadow-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
                <MapPin className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-brand-navy">15 km Smart Match</p>
                <p className="text-[11px] text-muted">Verified NGOs alerted</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-white p-2.5 shadow-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-mint-soft text-brand-teal">
                <QrCode className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-brand-navy">One-Time QR</p>
                <p className="text-[11px] text-muted">Verified pickup handover</p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-brand-navy px-3 py-2 text-white">
              <ShieldCheck className="h-4 w-4 shrink-0 text-brand-teal" />
              <span className="text-[11px] font-semibold">Manual Org Document Verification</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
