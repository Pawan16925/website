import React, { useEffect } from 'react';
import { AdminAuthProvider, useAdminAuth } from '../../context/AdminAuthContext';
import { AdminLoginView } from './AdminLoginView';
import { AdminDashboardView } from './AdminDashboardView';
import { AdminTableSkeleton } from '../../components/common/Skeleton';

const AdminAppContent: React.FC = () => {
  const { adminUser, isAdminAuthenticated, isCheckingSession } = useAdminAuth();
  const isAuthedAdmin = isAdminAuthenticated && adminUser?.role === 'platform_admin';

  useEffect(() => {
    if (!isCheckingSession) {
      if (!isAuthedAdmin) {
        if (typeof window !== 'undefined' && window.location.pathname !== '/admin/login') {
          window.history.replaceState(null, '', '/admin/login');
        }
      } else {
        if (typeof window !== 'undefined' && window.location.pathname !== '/admin/dashboard') {
          window.history.replaceState(null, '', '/admin/dashboard');
        }
      }
    }
  }, [isCheckingSession, isAuthedAdmin]);

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-100 select-none">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <AdminTableSkeleton rows={3} />
          <p className="text-xs text-slate-400 text-center mt-2">Verifying Admin Access...</p>
        </div>
      </div>
    );
  }

  if (isAuthedAdmin) {
    return <AdminDashboardView />;
  }

  return (
    <AdminLoginView
      onLoginSuccess={() => {
        if (typeof window !== 'undefined' && window.location.pathname !== '/admin/dashboard') {
          window.history.replaceState(null, '', '/admin/dashboard');
        }
      }}
    />
  );
};

export default function AdminSection() {
  return (
    <AdminAuthProvider>
      <AdminAppContent />
    </AdminAuthProvider>
  );
}
