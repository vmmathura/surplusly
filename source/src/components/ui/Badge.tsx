import React from 'react';

export type BadgeVariant = 'blue' | 'mint' | 'amber' | 'red' | 'neutral' | 'navy';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
}

const badgeClasses: Record<BadgeVariant, string> = {
  blue: 'bg-brand-blue-soft text-brand-blue border-brand-blue/15',
  mint: 'bg-brand-mint-soft text-[#007B68] border-brand-teal/20',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  neutral: 'bg-surface-canvas text-muted border-border-subtle',
  navy: 'bg-brand-navy text-white border-brand-navy',
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'blue',
  icon,
  className = '',
  children,
  ...props
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${badgeClasses[variant]} ${className}`}
      {...props}
    >
      {icon && <span className="inline-flex shrink-0">{icon}</span>}
      {children}
    </span>
  );
};
