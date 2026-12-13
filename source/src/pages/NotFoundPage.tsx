import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="mx-auto flex max-w-2xl px-4 py-20 sm:px-6">
      <Card padding="lg" className="w-full text-center">
        <Badge variant="amber">Page Not Found</Badge>
        <h1 className="mt-4 text-3xl font-extrabold text-brand-navy">
          We couldn&rsquo;t find that page
        </h1>
        <p className="mt-2 text-sm text-muted">
          The page you requested does not exist in this stage of Surplusly.
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            to="/"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-cerulean px-5 text-sm font-semibold text-white shadow-cta transition-colors hover:bg-brand-blue"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </Card>
    </div>
  );
};
