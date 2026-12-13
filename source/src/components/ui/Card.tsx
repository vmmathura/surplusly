import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'mint' | 'subtle' | 'navy';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hoverable?: boolean;
}

const variantClasses = {
  default: 'bg-white border border-border-subtle shadow-card',
  mint: 'bg-surplusly-mint-card border border-[#cdece5] shadow-card',
  subtle: 'bg-surplusly-soft-panel border border-border-subtle shadow-sm',
  navy: 'bg-brand-navy text-white border border-brand-navy shadow-card',
} as const;

const paddingClasses = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
} as const;

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  padding = 'md',
  hoverable = false,
  className = '',
  children,
  ...props
}) => {
  return (
    <div
      className={`rounded-card ${variantClasses[variant]} ${paddingClasses[padding]} ${
        hoverable ? 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
