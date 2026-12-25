import React from 'react';

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse bg-slate-200/80 rounded-xl ${className}`}
  />
);

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      <SkeletonBlock className="h-[52px] rounded-2xl" />
      <SkeletonBlock className="h-[52px] rounded-2xl" />
      <SkeletonBlock className="h-[52px] rounded-2xl" />
    </div>
    <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 space-y-3">
      <div className="flex justify-between">
        <div className="h-3 w-32 bg-slate-700 rounded animate-pulse" />
        <div className="h-3 w-20 bg-slate-700 rounded animate-pulse" />
      </div>
      <div className="h-10 w-44 bg-slate-700 rounded-lg animate-pulse" />
      <div className="h-4 w-56 bg-slate-800 rounded animate-pulse" />
    </div>
    <div className="grid grid-cols-2 gap-3">
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2.5">
          <SkeletonBlock className="h-3 w-20" />
          <SkeletonBlock className="h-7 w-28" />
          <SkeletonBlock className="h-3 w-24" />
        </div>
      ))}
    </div>
    <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
      <SkeletonBlock className="h-4 w-40" />
      <SkeletonBlock className="h-14 w-full rounded-xl" />
      <SkeletonBlock className="h-14 w-full rounded-xl" />
    </div>
  </div>
);

export const CardListSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="space-y-3" aria-busy="true" aria-label="Loading list">
    <div className="flex justify-between items-center px-1">
      <div className="space-y-1.5">
        <SkeletonBlock className="h-6 w-36" />
        <SkeletonBlock className="h-3 w-24" />
      </div>
      <SkeletonBlock className="h-9 w-28 rounded-xl" />
    </div>
    <SkeletonBlock className="h-11 w-full rounded-2xl" />
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <SkeletonBlock className="w-10 h-10 rounded-xl" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-4 w-32" />
              <SkeletonBlock className="h-3 w-24" />
            </div>
          </div>
          <SkeletonBlock className="h-6 w-20 rounded-full" />
        </div>
        <SkeletonBlock className="h-8 w-full rounded-xl" />
      </div>
    ))}
  </div>
);

export const FormSkeleton: React.FC = () => (
  <div
    className="bg-white p-5 rounded-3xl border border-slate-200 space-y-4 min-h-[280px]"
    aria-busy="true"
    aria-label="Loading settings"
  >
    <SkeletonBlock className="h-4 w-28" />
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <SkeletonBlock className="h-11 w-full" />
      <SkeletonBlock className="h-11 w-full" />
    </div>
    <SkeletonBlock className="h-4 w-32" />
    <SkeletonBlock className="h-11 w-full" />
    <SkeletonBlock className="h-11 w-full" />
    <SkeletonBlock className="h-12 w-full rounded-2xl" />
  </div>
);

export const AdminTableSkeleton: React.FC<{ rows?: number }> = ({ rows = 6 }) => (
  <div className="p-4 space-y-3" aria-busy="true" aria-label="Loading gym records">
    {Array.from({ length: rows }).map((_, idx) => (
      <div
        key={idx}
        className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-950/60 border border-slate-800/80"
      >
        <div className="space-y-1.5 flex-1">
          <div className="h-4 w-40 bg-slate-800 rounded animate-pulse" />
          <div className="h-3 w-56 bg-slate-800/70 rounded animate-pulse" />
        </div>
        <div className="h-6 w-20 bg-slate-800 rounded-full animate-pulse" />
        <div className="h-8 w-28 bg-slate-800 rounded-lg animate-pulse" />
      </div>
    ))}
  </div>
);

export const AdminStatsSkeleton: React.FC = () => (
  <div className="space-y-3" aria-busy="true" aria-label="Loading platform analytics">
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {[0, 1, 2].map((idx) => (
        <div key={idx} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <div className="flex justify-between items-center">
            <div className="h-3.5 w-28 bg-slate-800 rounded animate-pulse" />
            <div className="w-8 h-8 rounded-xl bg-slate-800 animate-pulse" />
          </div>
          <div className="h-8 w-24 bg-slate-800 rounded animate-pulse" />
          <div className="h-2.5 w-full bg-slate-800/70 rounded-full animate-pulse" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="h-3 w-20 bg-slate-800 rounded animate-pulse" />
          <div className="h-6 w-14 bg-slate-800 rounded animate-pulse" />
        </div>
      ))}
    </div>
  </div>
);

export const AdminHistorySkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="space-y-3" aria-busy="true" aria-label="Loading notification history">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-1">
            <div className="h-4 w-44 bg-slate-800 rounded animate-pulse" />
            <div className="h-5 w-28 bg-slate-800 rounded-full animate-pulse" />
          </div>
          <div className="h-3 w-24 bg-slate-800 rounded animate-pulse" />
        </div>
        <div className="h-3 w-full bg-slate-800/70 rounded animate-pulse" />
        <div className="h-3 w-2/3 bg-slate-800/60 rounded animate-pulse" />
      </div>
    ))}
  </div>
);

export const PortalSkeleton: React.FC = () => (
  <div
    className="min-h-screen bg-slate-950 text-slate-100 px-4 pt-6 space-y-4"
    aria-busy="true"
    aria-label="Loading member portal"
  >
    <div className="max-w-xl mx-auto space-y-4">
      <div className="h-14 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse" />
      <div className="h-64 rounded-3xl bg-slate-900 border border-slate-800 animate-pulse" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-24 rounded-3xl bg-slate-900 border border-slate-800 animate-pulse" />
        <div className="h-24 rounded-3xl bg-slate-900 border border-slate-800 animate-pulse" />
      </div>
      <div className="h-40 rounded-3xl bg-slate-900 border border-slate-800 animate-pulse" />
    </div>
  </div>
);
