import React from 'react';

export interface WorkspaceLayoutProps {
  sidebar: React.ReactNode;
  rightPanel?: React.ReactNode;
  header?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Reusable multi-column workspace shell matching the Surplusly reference layout
 * (left navigation sidebar + primary workspace + optional right trust/summary panel).
 */
export const WorkspaceLayout: React.FC<WorkspaceLayoutProps> = ({
  sidebar,
  rightPanel,
  header,
  children,
}) => {
  return (
    <div className="min-h-screen bg-surface-canvas text-brand-navy">
      {header}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <aside className="lg:col-span-3">{sidebar}</aside>
          <main className={rightPanel ? 'lg:col-span-6' : 'lg:col-span-9'}>{children}</main>
          {rightPanel && <aside className="lg:col-span-3">{rightPanel}</aside>}
        </div>
      </div>
    </div>
  );
};
