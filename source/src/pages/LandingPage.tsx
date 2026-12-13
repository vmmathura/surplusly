import React, { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  HandHeart,
  Mail,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type { PublicLayoutContext } from '@/components/layout/PublicLayout';
import { HeroIllustration } from '@/components/brand/HeroIllustration';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import {
  DONATION_CATEGORIES,
  DONOR_BENEFITS,
  HOW_IT_WORKS_STEPS,
  RECEIVER_BENEFITS,
  TRUST_GUARANTEES,
} from '@/data/landingData';

type CategoryFilter = 'all' | 'food' | 'non_food';

export const LandingPage: React.FC = () => {
  const { openAccessNotice } = useOutletContext<PublicLayoutContext>();
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [categoryQuery, setCategoryQuery] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  const filteredCategories = useMemo(() => {
    const normalized = categoryQuery.trim().toLowerCase();
    return DONATION_CATEGORIES.filter((cat) => {
      const matchesTab =
        categoryFilter === 'all'
          ? true
          : categoryFilter === 'food'
            ? cat.isFoodCategory
            : !cat.isFoodCategory;

      const matchesQuery =
        normalized.length === 0 ||
        cat.name.toLowerCase().includes(normalized) ||
        cat.description.toLowerCase().includes(normalized) ||
        cat.pricingRule.toLowerCase().includes(normalized);

      return matchesTab && matchesQuery;
    });
  }, [categoryFilter, categoryQuery]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText('support@surplusly.org');
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      setCopiedEmail(false);
    }
  };

  return (
    <div className="pb-16">
      {/* HERO SECTION */}
      <section id="home" className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <div className="relative overflow-hidden rounded-hero border border-[#d6e9f7] bg-surplusly-hero p-6 shadow-card sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
            {/* Hero Left Copy */}
            <div className="lg:col-span-6">
              <Badge variant="mint" icon={<Sparkles className="h-3.5 w-3.5" />}>
                Extra for You, Essential for Someone
              </Badge>

              <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-brand-navy sm:text-5xl lg:text-[54px]">
                Give More.
                <br />
                <span className="text-brand-teal">Waste Less.</span>
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                Donate surplus food and useful items, connect with verified local
                organizations within <strong className="text-brand-navy">15 km</strong>, and
                build a kinder, zero-waste community.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <Button
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => openAccessNotice('register')}
                >
                  Start Donating
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => openAccessNotice('register')}
                >
                  Request Items
                </Button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-brand-blue/10 pt-5 text-xs font-semibold text-brand-navy/85 sm:text-sm">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-brand-teal" />
                  Food Always 100% Free
                </span>
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-brand-blue" />
                  15 km Verified Org Alerts
                </span>
                <span className="inline-flex items-center gap-2">
                  <HandHeart className="h-4 w-4 text-brand-teal" />
                  One-Time QR Handover
                </span>
              </div>
            </div>

            {/* Hero Right Visual */}
            <div className="lg:col-span-6">
              <HeroIllustration />
            </div>
          </div>
        </div>
      </section>

      {/* ABOUT SECTION */}
      <section id="about" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <SectionHeader
              align="left"
              eyebrow="About Surplusly"
              title="A Safer, Verified Bridge for"
              highlight="Local Surplus"
              description="Surplusly is a peer-to-peer exchange built for real-world accountability. Whether you are a household, hotel, bakery, or business with surplus goods—or a verified shelter home, orphanage, or NGO—every step is structured around food safety, privacy, and verified impact."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
            <Card hoverable padding="md">
              <Badge variant="mint" className="mb-3">
                Zero-Profit Food Rule
              </Badge>
              <h3 className="text-base font-bold text-brand-navy">
                Food Categories Always Free
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Prepared Food, Bakery Items, and Packaged Food can never be priced—protected
                in both UI forms and server rules.
              </p>
            </Card>

            <Card hoverable padding="md">
              <Badge variant="blue" className="mb-3">
                Flexible Non-Food
              </Badge>
              <h3 className="text-base font-bold text-brand-navy">
                Donate Free or Low Price
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Electronics, clothes, books, stationery, and household goods can be gifted
                free or offered affordably via a separate Sales Wallet.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* DONATION CATEGORIES PREVIEW */}
      <section id="categories" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8">
        <SectionHeader
          eyebrow="9 Supported Categories"
          title="Everything Useful Finds a"
          highlight="Second Purpose"
          description="Each category features tailored safety fields—like preparation timestamps, FSSAI details, expiry windows, seal checks, and condition grades."
        />

        {/* Interactive Category Filter + Search */}
        <div className="mt-8 flex flex-col items-stretch justify-between gap-4 rounded-2xl border border-border-subtle bg-white p-4 shadow-card sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter donation categories">
            {(
              [
                { id: 'all', label: 'All 9 Categories' },
                { id: 'food', label: 'Food (Always Free)' },
                { id: 'non_food', label: 'Non-Food (Free / Low Price)' },
              ] as const
            ).map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? 'bg-brand-cerulean text-white shadow-sm'
                      : 'bg-surface-canvas text-brand-navy hover:bg-brand-blue-soft hover:text-brand-blue'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="w-full sm:w-72">
            <Input
              aria-label="Filter categories"
              placeholder="Search categories..."
              value={categoryQuery}
              onChange={(e) => setCategoryQuery(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </div>

        {/* Category Cards Grid */}
        {filteredCategories.length === 0 ? (
          <Card className="mt-6 text-center" padding="lg">
            <p className="text-sm font-semibold text-brand-navy">
              No categories matched &ldquo;{categoryQuery}&rdquo;.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => {
                setCategoryFilter('all');
                setCategoryQuery('');
              }}
            >
              Reset Filters
            </Button>
          </Card>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCategories.map((category) => {
              const Icon = category.icon;
              return (
                <Card key={category.id} hoverable padding="md" className="flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`flex h-12 w-12 items-center justify-center rounded-2xl ${category.iconBg} ${category.iconColor}`}
                      >
                        <Icon className="h-6 w-6" />
                      </span>
                      <Badge variant={category.isFoodCategory ? 'mint' : 'blue'}>
                        {category.pricingRule}
                      </Badge>
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-brand-navy">{category.name}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">
                      {category.description}
                    </p>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8">
        <SectionHeader
          eyebrow="End-to-End Workflow"
          title="How"
          highlight="Surplusly Works"
          description="From listing surplus items to verified one-time QR collection, every handoff is designed to be quick, private, and accountable."
        />

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.step} hoverable padding="md" className="relative flex flex-col">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-brand-blue">
                    STEP {item.step}
                  </span>
                  <Badge variant="neutral">{item.badge}</Badge>
                </div>
                <div className="mt-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-brand-navy">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{item.description}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* DONOR & RECEIVER BENEFITS */}
      <section id="benefits" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8">
        <SectionHeader
          eyebrow="Built for Both Sides"
          title="Designed for"
          highlight="Donors & Verified Organizations"
          description="Clear benefits whether you are sharing surplus meals and items or coordinating pickups for people in need."
        />

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Donor Card */}
          <Card padding="lg" className="border-t-4 border-t-brand-cerulean">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Badge variant="blue">For Donors</Badge>
                <h3 className="mt-3 text-xl font-extrabold text-brand-navy">
                  Share Surplus Safely &amp; Effortlessly
                </h3>
              </div>
              <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue sm:flex">
                <HandHeart className="h-6 w-6" />
              </span>
            </div>

            <div className="mt-6 space-y-4">
              {DONOR_BENEFITS.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <div
                    key={benefit.title}
                    className="flex items-start gap-3.5 rounded-2xl border border-border-subtle bg-surface-subtle p-4"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-blue shadow-sm">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-brand-navy">{benefit.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                        {benefit.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6">
              <Button
                variant="primary"
                rightIcon={<ArrowRight className="h-4 w-4" />}
                onClick={() => openAccessNotice('register')}
              >
                Register as Donor
              </Button>
            </div>
          </Card>

          {/* Receiver Card */}
          <Card padding="lg" className="border-t-4 border-t-brand-teal">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Badge variant="mint">For Receiver Organizations</Badge>
                <h3 className="mt-3 text-xl font-extrabold text-brand-navy">
                  Verified Access to Nearby Essentials
                </h3>
              </div>
              <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-mint-soft text-brand-teal sm:flex">
                <Users className="h-6 w-6" />
              </span>
            </div>

            <div className="mt-6 space-y-4">
              {RECEIVER_BENEFITS.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <div
                    key={benefit.title}
                    className="flex items-start gap-3.5 rounded-2xl border border-border-subtle bg-surface-subtle p-4"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-teal shadow-sm">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-brand-navy">{benefit.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                        {benefit.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6">
              <Button
                variant="teal"
                rightIcon={<ArrowRight className="h-4 w-4" />}
                onClick={() => openAccessNotice('register')}
              >
                Apply as Organization
              </Button>
            </div>
          </Card>
        </div>
      </section>

      {/* TRUST & VERIFICATION SECTION */}
      <section id="trust" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8">
        <Card variant="mint" padding="lg" className="overflow-hidden">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Badge variant="navy" icon={<ShieldCheck className="h-3.5 w-3.5 text-brand-teal" />}>
                Trust &amp; Security Architecture
              </Badge>
              <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
                A Trusted &amp; Secure Platform Built on Verification
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                Your donations, documents, and personal contact information stay protected.
                Every receiver organization completes manual document verification before
                claiming restricted items or receiving charitable funds.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Badge variant="mint">Verified Organizations</Badge>
                <Badge variant="blue">Secure Escrowed Payments</Badge>
                <Badge variant="mint">Private KYC Documents</Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {TRUST_GUARANTEES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white bg-white/90 p-5 shadow-sm"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-3.5 text-sm font-bold text-brand-navy">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </section>

      {/* CONTACT / SUPPORT CALLOUT */}
      <section id="contact" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 sm:pt-20 lg:px-8">
        <Card variant="navy" padding="lg" className="relative overflow-hidden">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <Badge variant="mint">Contact &amp; Onboarding Help</Badge>
              <h2 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">
                Partner With Surplusly in Your City
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">
                Questions about organization document verification, community food rescue drives,
                or platform onboarding? Reach our coordination team directly.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="mailto:support@surplusly.org"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-teal px-6 text-sm font-semibold text-white transition-colors hover:bg-[#00917B]"
              >
                <Mail className="h-4 w-4" />
                support@surplusly.org
              </a>
              <Button
                variant="outline"
                size="lg"
                leftIcon={copiedEmail ? <Check className="h-4 w-4 text-brand-teal" /> : <Copy className="h-4 w-4" />}
                onClick={handleCopyEmail}
              >
                {copiedEmail ? 'Email Copied' : 'Copy Email'}
              </Button>
            </div>
          </div>
        </Card>
      </section>
    </div>
  );
};
