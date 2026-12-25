import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GymProvider, useGym } from './context/GymContext';
import { ToastProvider } from './context/ToastContext';
import { Header } from './components/common/Header';
import { BottomNav } from './components/common/BottomNav';
import { FloatingActionButton } from './components/common/FloatingActionButton';
import { OfflineBanner } from './components/common/OfflineBanner';
import {
  DashboardSkeleton,
  CardListSkeleton,
  PortalSkeleton,
  AdminTableSkeleton
} from './components/common/Skeleton';
import { WelcomeScreen } from './views/auth/WelcomeScreen';
import { LoginScreen } from './views/auth/LoginScreen';
import { SignUpScreen } from './views/auth/SignUpScreen';
import { ForgotPasswordScreen } from './views/auth/ForgotPasswordScreen';
import { Member } from './types';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { App as CapApp } from '@capacitor/app';
import { extractPortalToken } from './utils/portal';

// Lazy-loaded route sections & views for smaller initial JS bundle and faster TTI
const AdminSection = lazy(() => import('./views/admin/AdminSection'));
const MemberPortalView = lazy(() =>
  import('./views/portal/MemberPortalView').then((m) => ({ default: m.MemberPortalView }))
);
const SubscriptionLockedScreen = lazy(() =>
  import('./components/subscription/SubscriptionLockedScreen').then((m) => ({
    default: m.SubscriptionLockedScreen
  }))
);
const OnboardingSetupScreen = lazy(() => import('./views/onboarding/OnboardingSetupScreen'));
const DashboardView = lazy(() =>
  import('./views/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const MembersView = lazy(() =>
  import('./views/MembersView').then((m) => ({ default: m.MembersView }))
);
const PlansView = lazy(() =>
  import('./views/PlansView').then((m) => ({ default: m.PlansView }))
);
const PaymentsView = lazy(() =>
  import('./views/PaymentsView').then((m) => ({ default: m.PaymentsView }))
);
const MoreView = lazy(() =>
  import('./views/MoreView').then((m) => ({ default: m.MoreView }))
);

// Lazy-loaded heavy modals (only fetched when opened)
const AddMemberModal = lazy(() =>
  import('./components/member/AddMemberModal').then((m) => ({ default: m.AddMemberModal }))
);
const MemberProfileModal = lazy(() =>
  import('./components/member/MemberProfileModal').then((m) => ({ default: m.MemberProfileModal }))
);
const DeleteMemberConfirmModal = lazy(() =>
  import('./components/member/DeleteMemberConfirmModal').then((m) => ({
    default: m.DeleteMemberConfirmModal
  }))
);
const AddMembershipPlanModal = lazy(() =>
  import('./components/plan/AddMembershipPlanModal').then((m) => ({
    default: m.AddMembershipPlanModal
  }))
);
const QuickCollectPaymentModal = lazy(() =>
  import('./components/payment/QuickCollectPaymentModal').then((m) => ({
    default: m.QuickCollectPaymentModal
  }))
);
const NotificationDrawer = lazy(() =>
  import('./components/common/NotificationDrawer').then((m) => ({
    default: m.NotificationDrawer
  }))
);

const MainAppContent: React.FC = () => {
  const {
    currentUser,
    currentGym,
    isAuthenticated,
    authScreen,
    isLoading,
    subscription,
    isSubscriptionActive,
    refreshSubscription,
    logOut
  } = useAuth();
  const {
    activeTab,
    members,
    plans,
    payments,
    isDataLoading
  } = useGym();

  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [showAddPlanModal, setShowAddPlanModal] = useState(false);
  const [showCollectPaymentModal, setShowCollectPaymentModal] = useState(false);
  const [showNotificationDrawer, setShowNotificationDrawer] = useState(false);
  const [selectedMemberForProfile, setSelectedMemberForProfile] = useState<Member | null>(null);
  const [deletingMember, setDeletingMember] = useState<Member | null>(null);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      try {
        StatusBar.setStyle({ style: Style.Dark });
        StatusBar.setBackgroundColor({ color: '#090d16' });
      } catch (err) {
        console.warn('StatusBar plugin error:', err);
      }

      const backListener = CapApp.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack) {
          window.history.back();
        } else {
          CapApp.exitApp();
        }
      });

      return () => {
        backListener.then((sub) => sub.remove()).catch(() => {});
      };
    }
  }, []);

  const handleSelectMemberById = (memberId: string) => {
    const member = members.find((m) => m.id === memberId);
    if (member) {
      setSelectedMemberForProfile(member);
    }
  };

  // Loading Splash Screen with fixed image dimensions to prevent CLS
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-slate-900 select-none animate-in fade-in duration-200">
        <div className="flex flex-col items-center max-w-xs text-center">
          <img
            src="/logo.png"
            alt="GymStax"
            width={96}
            height={96}
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl object-cover shadow-soft ring-1 ring-slate-200"
          />
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-4">
            GymStax
          </h1>
          <p className="text-xs font-semibold text-slate-500 mt-1">
            Smart Gym &amp; Fitness Management
          </p>
          <div className="w-32 h-1 bg-slate-200 rounded-full mt-6 overflow-hidden">
            <div className="h-full bg-slate-900 rounded-full animate-pulse w-full" />
          </div>
        </div>
      </div>
    );
  }

  const renderAuthScreen = () => {
    switch (authScreen) {
      case 'welcome':
        return <WelcomeScreen />;
      case 'login':
        return <LoginScreen />;
      case 'signup':
        return <SignUpScreen />;
      case 'forgot_password':
        return <ForgotPasswordScreen />;
      default:
        return <WelcomeScreen />;
    }
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'home':
        return (
          <Suspense fallback={<DashboardSkeleton />}>
            <DashboardView
              onOpenAddMember={() => setShowAddMemberModal(true)}
              onOpenCollectPayment={() => setShowCollectPaymentModal(true)}
              onOpenAddPlan={() => setShowAddPlanModal(true)}
              onOpenMemberProfile={(m) => setSelectedMemberForProfile(m)}
            />
          </Suspense>
        );
      case 'members':
        return (
          <Suspense fallback={<CardListSkeleton count={4} />}>
            <MembersView
              onOpenAddMember={() => setShowAddMemberModal(true)}
              selectedMemberFromNav={selectedMemberForProfile}
            />
          </Suspense>
        );
      case 'plans':
        return (
          <Suspense fallback={<CardListSkeleton count={3} />}>
            <PlansView />
          </Suspense>
        );
      case 'payments':
        return (
          <Suspense fallback={<CardListSkeleton count={4} />}>
            <PaymentsView />
          </Suspense>
        );
      case 'more':
        return (
          <Suspense fallback={<CardListSkeleton count={3} />}>
            <MoreView />
          </Suspense>
        );
      default:
        return null;
    }
  };

  const isAuthedAndReady = isAuthenticated && authScreen === 'app';

  if (!isAuthedAndReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-3 sm:p-6 selection:bg-brand-500 selection:text-white">
        <main className="w-full max-w-md page-transition">{renderAuthScreen()}</main>
      </div>
    );
  }

  if (!isSubscriptionActive) {
    return (
      <Suspense fallback={<DashboardSkeleton />}>
        <SubscriptionLockedScreen
          gym={currentGym}
          subscription={subscription}
          ownerName={currentUser?.owner_name}
          onRefresh={refreshSubscription}
          onSignOut={logOut}
        />
      </Suspense>
    );
  }

  // Wait for Supabase gym bootstrap before deciding first-time onboarding vs dashboard
  if (isDataLoading && currentGym?.onboarding_completed === undefined) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Header onOpenNotifications={() => setShowNotificationDrawer(true)} />
        <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 pt-[74px] sm:pt-[78px] pb-28">
          <DashboardSkeleton />
        </main>
      </div>
    );
  }

  const hasLegacyOnboardingDone = Boolean(
    currentGym?.id &&
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(`gymstax_onboarding_done_${currentGym.id}`) === '1'
  );

  // First-time gym onboarding: strictly governed by persisted DB flag (or all-empty fallback before DB migration),
  // never interrupting existing customers who have completed onboarding or already have real data.
  const needsOnboarding = Boolean(
    currentGym &&
      !isDataLoading &&
      (currentGym.onboarding_completed === false ||
        (currentGym.onboarding_completed === undefined &&
          !hasLegacyOnboardingDone &&
          members.length === 0 &&
          plans.length === 0 &&
          payments.length === 0))
  );

  if (needsOnboarding) {
    return (
      <Suspense fallback={<DashboardSkeleton />}>
        <OnboardingSetupScreen />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col selection:bg-brand-500 selection:text-white">
      <Header onOpenNotifications={() => setShowNotificationDrawer(true)} />

      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 pt-[74px] sm:pt-[78px] pb-28">
        <div key={activeTab} className="page-transition">
          {renderTabContent()}
        </div>
      </main>

      <FloatingActionButton
        onAddMember={() => setShowAddMemberModal(true)}
        onCollectPayment={() => setShowCollectPaymentModal(true)}
        onAddPlan={() => setShowAddPlanModal(true)}
      />

      <BottomNav />

      <Suspense fallback={null}>
        {showAddMemberModal && (
          <AddMemberModal
            isOpen={showAddMemberModal}
            onClose={() => setShowAddMemberModal(false)}
          />
        )}

        {showAddPlanModal && (
          <AddMembershipPlanModal
            isOpen={showAddPlanModal}
            onClose={() => setShowAddPlanModal(false)}
          />
        )}

        {showCollectPaymentModal && (
          <QuickCollectPaymentModal
            isOpen={showCollectPaymentModal}
            onClose={() => setShowCollectPaymentModal(false)}
          />
        )}

        {showNotificationDrawer && (
          <NotificationDrawer
            isOpen={showNotificationDrawer}
            onClose={() => setShowNotificationDrawer(false)}
            onSelectMember={handleSelectMemberById}
          />
        )}

        {selectedMemberForProfile && !deletingMember && (
          <MemberProfileModal
            member={selectedMemberForProfile}
            isOpen={!!selectedMemberForProfile}
            onClose={() => setSelectedMemberForProfile(null)}
            onRequestDelete={(m) => {
              setSelectedMemberForProfile(null);
              setDeletingMember(m);
            }}
          />
        )}

        {deletingMember && (
          <DeleteMemberConfirmModal
            member={deletingMember}
            isOpen={!!deletingMember}
            onClose={() => setDeletingMember(null)}
          />
        )}
      </Suspense>
    </div>
  );
};

export function App() {
  const [portalToken, setPortalToken] = useState<string | null>(() => extractPortalToken());
  const [isAdminPath, setIsAdminPath] = useState<boolean>(() => {
    return typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
  });

  useEffect(() => {
    const handlePopState = () => {
      setPortalToken(extractPortalToken());
      setIsAdminPath(typeof window !== 'undefined' && window.location.pathname.startsWith('/admin'));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return (
    <ToastProvider>
      <OfflineBanner />
      {portalToken ? (
        <Suspense fallback={<PortalSkeleton />}>
          <MemberPortalView token={portalToken} />
        </Suspense>
      ) : isAdminPath ? (
        <Suspense
          fallback={
            <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
              <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <AdminTableSkeleton rows={3} />
              </div>
            </div>
          }
        >
          <AdminSection />
        </Suspense>
      ) : (
        <AuthProvider>
          <GymProvider>
            <MainAppContent />
          </GymProvider>
        </AuthProvider>
      )}
    </ToastProvider>
  );
}

export default App;
