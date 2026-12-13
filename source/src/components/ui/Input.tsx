import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightAddon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, leftIcon, rightAddon, id, className = '', ...props }, ref) => {
    const inputId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-xs font-semibold text-brand-navy"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="pointer-events-none absolute left-3.5 text-muted">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={`h-11 w-full rounded-xl border bg-white text-sm text-brand-navy placeholder:text-muted/75 transition-colors focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15 ${
              leftIcon ? 'pl-10' : 'pl-3.5'
            } ${rightAddon ? 'pr-12' : 'pr-3.5'} ${
              error ? 'border-red-400 focus:border-red-500 focus:ring-red-200' : 'border-border-subtle'
            } ${className}`}
            {...props}
          />
          {rightAddon && <div className="absolute right-3 flex items-center">{rightAddon}</div>}
        </div>
        {error ? (
          <p className="mt-1 text-xs font-medium text-red-600">{error}</p>
        ) : (
          hint && <p className="mt-1 text-xs text-muted">{hint}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
