import React from 'react';
import { Badge } from './Badge';

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  highlight?: string;
  description?: string;
  align?: 'left' | 'center';
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  eyebrow,
  title,
  highlight,
  description,
  align = 'center',
  className = '',
}) => {
  const isCentered = align === 'center';

  return (
    <div className={`${isCentered ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl text-left'} ${className}`}>
      {eyebrow && (
        <Badge variant="mint" className="mb-3 uppercase tracking-wider text-[11px]">
          {eyebrow}
        </Badge>
      )}
      <h2 className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl lg:text-4xl">
        {title}{' '}
        {highlight && <span className="text-brand-teal">{highlight}</span>}
      </h2>
      {description && (
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">{description}</p>
      )}
    </div>
  );
};
