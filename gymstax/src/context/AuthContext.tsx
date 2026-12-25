import React, { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import { supabase, isSupabaseConfigured, getSupabaseConfigIssue } from '../lib/supabase';
import { UserProfile, Gym, GymStaxSubscription, GymStaxSubscriptionStatus, UserRole } from '../types';
import { generateUUID } from '../utils/uuid';
import { isSubscriptionActive, getEffectiveSubscriptionStatus } from '../utils/subscription';
import { classifyError, getUserFriendlyErrorMessage } from '../utils/errorHandler';
import { setAuthSessionCookies, clearAuthSessionCookies } from '../utils/cookieManager';
import { purgeAllUserCacheOnLogout } from '../utils/cacheManager';
import { getConnectivityStatus, subscribeConnectivity } from '../utils/networkMonitor';
import { SlidingWindowRateLimiter } from '../utils/resilience';
import { sanitizeText, sanitizeSafeUrl, isValidEmail, isValidPhone, parseBoundedNumber } from '../utils/validation';

const authActionLimiter = new SlidingWindowRateLimiter(10, 60000);

export type AuthScreen =
  | 'welcome'
  | 'login'
  | 'signup'
  | 'forgot_password'
  | 'app';

export interface SignUpData {
  ownerName: string;
  gymName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword?: string;
  address?: string;
}

interface AuthContextType {
  currentUser: UserProfile | null;
  currentGym: Gym | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authScreen: AuthScreen;
  setAuthScreen: (screen: AuthScreen) => void;
  errorMessage: string | null;
  clearError: () => void;
  isOnline: boolean;
  isCloudConnected: boolean;

  // GymStax Platform Subscription
  subscription: GymStaxSubscription | null;
  isSubscriptionActive: boolean;
  subscriptionStatus: GymStaxSubscriptionStatus;
  refreshSubscription: () => Promise<void>;
  refreshUserData: () => Promise<void>;
  userRole: UserRole;

  // Auth Operations (Email + Password, NO OTP)
  signUp: (data: SignUpData) => Promise<boolean>;
  logIn: (email: string, password: string) => Promise<boolean>;
  forgotPassword: (email: string) => Promise<{ success: boolean; message: string }>;
  logOut: () => Promise<void>;
  updateProfileAndGym: (data: {
    ownerName?: string;
    phone?: string;
    gymName?: string;
    address?: string;
    logoUrl?: string;
    upiId?: string;
    currencySymbol?: string;
    expiryAlertDays?: number;
    termsNote?: string;
    invoicePrefix?: string;
    onboardingCompleted?: boolean;
  }) => Promise<boolean>;
  completeOnboarding: () => Promise<boolean>;
  deleteAccount: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const getInitialAuthScreen = (): AuthScreen => {
  if (typeof window === 'undefined' || !window.location) return 'login';
  const path = window.location.pathname.toLowerCase();
  if (path === '/signup' || path === '/register') return 'signup';
  if (path === '/forgot-password' || path === '/forgot') return 'forgot_password';
  if (path === '/welcome') return 'welcome';
  return 'login';
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [currentGym, setCurrentGym] = useState<Gym | null>(null);
  const [subscription, setSubscription] = useState<GymStaxSubscription | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authScreen, setAuthScreenState] = useState<AuthScreen>(() => getInitialAuthScreen());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() => getConnectivityStatus().isOnline);

  const isCloud = isSupabaseConfigured();
  const isManualLogoutRef = useRef<boolean>(false);

  const setAuthScreen = (screen: AuthScreen) => {
    setAuthScreenState(screen);
    if (typeof window !== 'undefined' && window.location) {
      if (!window.location.pathname.startsWith('/member') && !window.location.pathname.startsWith('/portal')) {
        let targetPath = '/login';
        if (screen === 'signup') targetPath = '/signup';
        else if (screen === 'forgot_password') targetPath = '/forgot-password';
        else if (screen === 'welcome') targetPath = '/welcome';
        else if (screen === 'app') {
          const p = window.location.pathname;
          targetPath = (p === '/login' || p === '/signup' || p === '/welcome' || p === '/forgot-password' || p === '/') ? '/dashboard' : p;
        }

        if (window.location.pathname !== targetPath) {
          window.history.pushState(null, '', targetPath);
        }
      }
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      if (!window.location.pathname.startsWith('/member') && !window.location.pathname.startsWith('/portal')) {
        const screenFromUrl = getInitialAuthScreen();
        setAuthScreenState((curr) => (curr === 'app' ? curr : screenFromUrl));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Subscribe to active connectivity monitor
  useEffect(() => {
    return subscribeConnectivity((snapshot) => {
      setIsOnline(snapshot.isOnline);
    });
  }, []);

  const clearError = () => setErrorMessage(null);

  // Load or initialize GymStax Platform Subscription (strictly throws on genuine DB/network errors)
  const loadOrInitSubscription = useCallback(
    async (gymId: string, gymCreatedAt?: string): Promise<GymStaxSubscription> => {
      const { data: subData, error: subFetchErr } = await supabase
        .from('gymstax_subscriptions')
        .select('*')
        .eq('gym_id', gymId)
        .maybeSingle();

      if (subFetchErr) {
        throw subFetchErr;
      }

      if (subData) {
        setSubscription(subData);
        return subData;
      }

      const trialStarted = gymCreatedAt || new Date().toISOString();
      const trialEnd = new Date(new Date(trialStarted).getTime() + 10 * 24 * 60 * 60 * 1000).toISOString();
      const newSub: GymStaxSubscription = {
        id: generateUUID(),
        gym_id: gymId,
        status: 'trial',
        trial_started_at: trialStarted,
        trial_ends_at: trialEnd,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { data: insertedSub, error: insErr } = await supabase
        .from('gymstax_subscriptions')
        .insert(newSub)
        .select()
        .single();

      if (insErr) {
        throw insErr;
      }

      setSubscription(insertedSub);
      return insertedSub;
    },
    []
  );

  // Load or initialize Supabase User Profile & Gym Entity (never fabricates fake local data on error)
  const loadSupabaseUserData = useCallback(
    async (userId: string, email: string) => {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr) {
        throw userErr;
      }

      const pendingRaw = localStorage.getItem('gymstax_pending_registration');
      let pending: any = null;
      if (pendingRaw) {
        try {
          pending = JSON.parse(pendingRaw);
        } catch {
          localStorage.removeItem('gymstax_pending_registration');
        }
      }

      const metaName = userData?.user?.user_metadata?.owner_name || pending?.ownerName || email.split('@')[0];
      const metaPhone = userData?.user?.user_metadata?.phone || pending?.phone || '';

      // 1. Fetch Profile
      const { data: profileData, error: profFetchErr } = await supabase
        .from('profiles')
        .select('id, owner_name, email, phone, role, created_at, updated_at')
        .eq('id', userId)
        .maybeSingle();

      if (profFetchErr) {
        throw profFetchErr;
      }

      let activeProfile: UserProfile;
      if (profileData) {
        activeProfile = profileData;
        if ((!activeProfile.owner_name || !activeProfile.phone) && (metaName || metaPhone)) {
          const updates: Record<string, any> = { updated_at: new Date().toISOString() };
          if (!activeProfile.owner_name && metaName) updates.owner_name = metaName;
          if (!activeProfile.phone && metaPhone) updates.phone = metaPhone;
          const { data: updatedProf, error: updProfErr } = await supabase
            .from('profiles')
            .update(updates)
            .eq('id', userId)
            .select()
            .maybeSingle();
          if (updProfErr) {
            throw updProfErr;
          }
          if (updatedProf) activeProfile = updatedProf;
        }
      } else {
        const newProfilePayload = {
          id: userId,
          owner_name: metaName,
          email: email.trim().toLowerCase(),
          phone: metaPhone,
          role: 'gym_owner',
          updated_at: new Date().toISOString()
        };

        const { data: insertedProf, error: insErr } = await supabase
          .from('profiles')
          .upsert(newProfilePayload, { onConflict: 'id' })
          .select()
          .single();

        if (insErr || !insertedProf) {
          throw insErr || new Error('Unable to create user profile in database.');
        }
        activeProfile = insertedProf;
      }

      // 2. Fetch Gym for this owner
      const { data: gymList, error: gymFetchErr } = await supabase
        .from('gyms')
        .select('*')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false })
        .limit(1);

      if (gymFetchErr) {
        throw gymFetchErr;
      }

      let targetGym: Gym;
      if (gymList && gymList.length > 0) {
        targetGym = gymList[0];
      } else {
        const gymNameFromMeta =
          userData?.user?.user_metadata?.gym_name || pending?.gymName || `${activeProfile.owner_name}'s Gym`;
        const addressFromMeta = userData?.user?.user_metadata?.address || pending?.address || '';
        const phoneFromMeta = userData?.user?.user_metadata?.phone || activeProfile.phone || '';

        const newGymId = generateUUID();
        const newGymPayload = {
          id: newGymId,
          owner_id: userId,
          gym_name: gymNameFromMeta,
          address: addressFromMeta,
          phone: phoneFromMeta,
          currency_symbol: '₹',
          expiry_alert_days: 7,
          terms_note: 'Memberships are non-transferable. Please carry clean workout shoes and a towel.',
          invoice_prefix: 'GYM',
          onboarding_completed: false
        };

        let { data: createdGym, error: gymInsErr } = await supabase
          .from('gyms')
          .insert(newGymPayload)
          .select()
          .single();

        // Backward-compatible retry if live DB schema has not yet added onboarding_completed
        if (
          gymInsErr &&
          (String(gymInsErr.message || '').toLowerCase().includes('onboarding_completed') ||
            String(gymInsErr.code || '') === 'PGRST204')
        ) {
          const { onboarding_completed: _omit, ...legacyPayload } = newGymPayload;
          const retry = await supabase.from('gyms').insert(legacyPayload).select().single();
          createdGym = retry.data ? { ...retry.data, onboarding_completed: false } : null;
          gymInsErr = retry.error;
        }

        if (gymInsErr || !createdGym) {
          throw gymInsErr || new Error('Unable to create gym entity in database.');
        }

        targetGym = createdGym;
      }

      // 3. Fetch or Init Subscription before marking authenticated
      await loadOrInitSubscription(targetGym.id, targetGym.created_at);

      setCurrentUser(activeProfile);
      setCurrentGym(targetGym);
      localStorage.removeItem('gymstax_pending_registration');
    },
    [loadOrInitSubscription]
  );

  // Restore authenticated session on initial launch
  const restoreSession = useCallback(
    async (isMountedCheck: () => boolean = () => true) => {
      if (!isCloud) {
        purgeAllUserCacheOnLogout();
        clearAuthSessionCookies();
        if (isMountedCheck()) {
          setCurrentUser(null);
          setCurrentGym(null);
          setSubscription(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const {
          data: { session },
          error
        } = await supabase.auth.getSession();

        if (error) {
          throw error;
        }

        if (session?.user && isMountedCheck()) {
          await loadSupabaseUserData(session.user.id, session.user.email || '');
          if (isMountedCheck()) {
            setAuthSessionCookies(session.user.id, session.expires_at);
            setErrorMessage(null);
            setAuthScreenState('app');
          }
        } else if (isMountedCheck()) {
          clearAuthSessionCookies();
          setCurrentUser(null);
          setCurrentGym(null);
          setSubscription(null);
          setAuthScreenState((prev) =>
            prev === 'signup' || prev === 'forgot_password' || prev === 'welcome'
              ? prev
              : getInitialAuthScreen()
          );
        }
      } catch (err) {
        if (!isMountedCheck()) return;

        const details = classifyError(err, 'Unable to verify your session. Please try again.');
        if (details.isAuthOrSecurityError && !details.isConfigError) {
          await supabase.auth.signOut().catch(() => {});
          clearAuthSessionCookies();
          purgeAllUserCacheOnLogout();
        }

        setCurrentUser(null);
        setCurrentGym(null);
        setSubscription(null);
        setErrorMessage(details.userMessage);
        setAuthScreenState((prev) =>
          prev === 'signup' || prev === 'forgot_password' || prev === 'welcome'
            ? prev
            : getInitialAuthScreen()
        );
      } finally {
        if (isMountedCheck()) {
          setIsLoading(false);
        }
      }
    },
    [isCloud, loadSupabaseUserData]
  );

  useEffect(() => {
    let isMounted = true;
    const isMountedCheck = () => isMounted;

    void restoreSession(isMountedCheck);

    // Real-time auth state subscription
    let authSubscription: any = null;
    if (isCloud) {
      const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
        if (!isMounted) return;

        if (event === 'SIGNED_OUT') {
          clearAuthSessionCookies();
          purgeAllUserCacheOnLogout();
          setCurrentUser(null);
          setCurrentGym(null);
          setSubscription(null);
          if (!isManualLogoutRef.current) {
            setErrorMessage('Your session has expired. Please log in again.');
          }
          setAuthScreenState('login');
        } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          if (session?.user) {
            setAuthSessionCookies(session.user.id, session.expires_at);
          }
        }
      });
      authSubscription = listener?.subscription;
    }

    // Automatically re-attempt session/data sync when connectivity is restored
    const handleOnlineRestore = () => {
      if (!isMounted || !isCloud) return;
      void restoreSession(isMountedCheck);
    };
    window.addEventListener('gymstax:online', handleOnlineRestore);

    return () => {
      isMounted = false;
      window.removeEventListener('gymstax:online', handleOnlineRestore);
      if (authSubscription) authSubscription.unsubscribe();
    };
  }, [isCloud, restoreSession]);

  const refreshSubscription = async () => {
    if (currentGym && isCloud) {
      await loadOrInitSubscription(currentGym.id, currentGym.created_at);
    }
  };

  const refreshUserData = async () => {
    if (!isCloud) return;
    const {
      data: { session },
      error
    } = await supabase.auth.getSession();
    if (error) throw error;
    if (session?.user) {
      await loadSupabaseUserData(session.user.id, session.user.email || '');
    }
  };

  // 1. SIGNUP (Email + Password, NO OTP, Direct to Dashboard)
  const signUp = async (data: SignUpData): Promise<boolean> => {
    setErrorMessage(null);

    if (!isCloud) {
      setErrorMessage(
        getSupabaseConfigIssue() || 'Supabase is not configured. Please check your .env settings.'
      );
      return false;
    }

    const rateCheck = authActionLimiter.tryConsume();
    if (!rateCheck.allowed) {
      setErrorMessage(`Too many attempts. Please wait ${Math.ceil(rateCheck.retryAfterMs / 1000)}s and try again.`);
      return false;
    }

    const cleanOwnerName = sanitizeText(data.ownerName, 100);
    const cleanGymName = sanitizeText(data.gymName, 120);
    const cleanEmail = sanitizeText(data.email, 150).toLowerCase();
    const cleanPhone = sanitizeText(data.phone, 20);
    const cleanAddress = sanitizeText(data.address, 240);

    if (!cleanOwnerName) {
      setErrorMessage('Please enter gym owner name.');
      return false;
    }
    if (!cleanGymName) {
      setErrorMessage('Please enter gym name.');
      return false;
    }
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return false;
    }
    if (!cleanPhone || !isValidPhone(cleanPhone)) {
      setErrorMessage('Please enter a valid 10-digit phone number.');
      return false;
    }
    if (!data.password || data.password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return false;
    }
    if (data.confirmPassword && data.password !== data.confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return false;
    }

    setIsLoading(true);

    try {
      localStorage.setItem(
        'gymstax_pending_registration',
        JSON.stringify({
          ownerName: cleanOwnerName,
          phone: cleanPhone,
          gymName: cleanGymName,
          address: cleanAddress
        })
      );

      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password: data.password,
        options: {
          data: {
            owner_name: cleanOwnerName,
            phone: cleanPhone,
            gym_name: cleanGymName,
            address: cleanAddress
          }
        }
      });

      if (authErr) {
        setErrorMessage(getUserFriendlyErrorMessage(authErr, 'Unable to create account. Please try again.'));
        return false;
      }

      const userId = authData.user?.id;
      if (!userId) {
        setErrorMessage('Unable to register user. Please try again.');
        return false;
      }

      let activeSession = authData.session;
      if (!activeSession) {
        const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
          email: data.email.trim().toLowerCase(),
          password: data.password
        });
        if (signInData?.session) {
          activeSession = signInData.session;
        } else if (signInErr && !signInErr.message?.toLowerCase().includes('email not confirmed')) {
          setErrorMessage(getUserFriendlyErrorMessage(signInErr, 'Unable to sign in after registration.'));
          return false;
        }
      }

      if (activeSession) {
        setAuthSessionCookies(userId, activeSession.expires_at);
        await loadSupabaseUserData(userId, data.email.trim().toLowerCase());
        setAuthScreen('app');
        return true;
      }

      setErrorMessage('Registration successful! Please check your email to confirm your account, then log in.');
      setAuthScreen('login');
      return true;
    } catch (err: any) {
      setErrorMessage(getUserFriendlyErrorMessage(err, 'Registration failed. Please try again.'));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // 2. LOGIN (Email + Password, NO OTP)
  const logIn = async (email: string, password: string): Promise<boolean> => {
    setErrorMessage(null);

    if (!isCloud) {
      setErrorMessage(
        getSupabaseConfigIssue() || 'Supabase is not configured. Please check your .env settings.'
      );
      return false;
    }

    const rateCheck = authActionLimiter.tryConsume();
    if (!rateCheck.allowed) {
      setErrorMessage(`Too many login attempts. Please wait ${Math.ceil(rateCheck.retryAfterMs / 1000)}s and try again.`);
      return false;
    }

    const cleanEmail = sanitizeText(email, 150).toLowerCase();
    if (!cleanEmail) {
      setErrorMessage('Please enter email address.');
      return false;
    }
    if (!password) {
      setErrorMessage('Please enter password.');
      return false;
    }

    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (error) {
        setErrorMessage(getUserFriendlyErrorMessage(error, 'Incorrect email or password. Please try again.'));
        return false;
      }

      if (!data.user) {
        setErrorMessage('Unable to sign in. Please try again.');
        return false;
      }

      setAuthSessionCookies(data.user.id, data.session?.expires_at);
      await loadSupabaseUserData(data.user.id, data.user.email || email);
      setAuthScreen('app');
      return true;
    } catch (err: any) {
      setErrorMessage(getUserFriendlyErrorMessage(err, 'Unable to sign in. Please try again.'));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // 3. FORGOT PASSWORD
  const forgotPassword = async (email: string): Promise<{ success: boolean; message: string }> => {
    setErrorMessage(null);

    if (!isCloud) {
      return {
        success: false,
        message: getSupabaseConfigIssue() || 'Supabase is not configured. Please check your .env settings.'
      };
    }

    const rateCheck = authActionLimiter.tryConsume();
    if (!rateCheck.allowed) {
      return {
        success: false,
        message: `Too many requests. Please wait ${Math.ceil(rateCheck.retryAfterMs / 1000)}s and try again.`
      };
    }

    const cleanEmail = sanitizeText(email, 150).toLowerCase();
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      return { success: false, message: 'Please enter a valid email address.' };
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
      if (error) {
        return {
          success: false,
          message: getUserFriendlyErrorMessage(error, 'Unable to send password reset email. Please try again.')
        };
      }
      return {
        success: true,
        message: `Password reset link sent to ${email}. Check your inbox.`
      };
    } catch (err: any) {
      return {
        success: false,
        message: getUserFriendlyErrorMessage(err, 'Unable to send password reset email. Please try again.')
      };
    }
  };

  // 4. LOGOUT
  const logOut = async () => {
    setIsLoading(true);
    isManualLogoutRef.current = true;
    try {
      if (isCloud) {
        await supabase.auth.signOut().catch(() => {});
      }
      clearAuthSessionCookies();
      purgeAllUserCacheOnLogout(currentGym?.id);
      setCurrentUser(null);
      setCurrentGym(null);
      setSubscription(null);
      setErrorMessage(null);
      setAuthScreen('login');
    } finally {
      isManualLogoutRef.current = false;
      setIsLoading(false);
    }
  };

  // 5. UPDATE PROFILE & GYM
  const updateProfileAndGym = async (data: {
    ownerName?: string;
    phone?: string;
    gymName?: string;
    address?: string;
    logoUrl?: string;
    upiId?: string;
    currencySymbol?: string;
    expiryAlertDays?: number;
    termsNote?: string;
    invoicePrefix?: string;
    onboardingCompleted?: boolean;
  }): Promise<boolean> => {
    if (!currentUser) return false;
    if (!isCloud) {
      setErrorMessage(getSupabaseConfigIssue() || 'Supabase is not configured.');
      return false;
    }

    setErrorMessage(null);

    const updatedProfile: UserProfile = {
      ...currentUser,
      owner_name: data.ownerName !== undefined ? sanitizeText(data.ownerName, 100) : currentUser.owner_name,
      phone: data.phone !== undefined ? sanitizeText(data.phone, 20) : currentUser.phone,
      updated_at: new Date().toISOString()
    };

    const targetGym = currentGym || {
      id: generateUUID(),
      owner_id: currentUser.id,
      gym_name: sanitizeText(data.gymName, 120) || `${updatedProfile.owner_name}'s Gym`,
      address: sanitizeText(data.address, 240) || '',
      phone: sanitizeText(data.phone, 20) || updatedProfile.phone || '',
      logo_url: '',
      upi_id: '',
      currency_symbol: '₹',
      expiry_alert_days: 7,
      terms_note: 'Memberships are non-transferable. Please carry clean workout shoes and a towel.',
      invoice_prefix: 'GYM',
      onboarding_completed: data.onboardingCompleted ?? false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const safeLogoUrl = data.logoUrl !== undefined ? sanitizeSafeUrl(data.logoUrl) : targetGym.logo_url;

    const updatedGym: Gym = {
      ...targetGym,
      gym_name: data.gymName !== undefined ? sanitizeText(data.gymName, 120) : targetGym.gym_name,
      address: data.address !== undefined ? sanitizeText(data.address, 240) : targetGym.address,
      phone: data.phone !== undefined ? sanitizeText(data.phone, 20) : targetGym.phone,
      logo_url: safeLogoUrl,
      upi_id: data.upiId !== undefined ? sanitizeText(data.upiId, 100) : targetGym.upi_id,
      currency_symbol: data.currencySymbol !== undefined ? sanitizeText(data.currencySymbol, 6) || '₹' : targetGym.currency_symbol,
      expiry_alert_days:
        data.expiryAlertDays !== undefined
          ? parseBoundedNumber(data.expiryAlertDays, 1, 90, 7)
          : targetGym.expiry_alert_days,
      terms_note: data.termsNote !== undefined ? sanitizeText(data.termsNote, 400) : targetGym.terms_note,
      invoice_prefix:
        data.invoicePrefix !== undefined
          ? sanitizeText(data.invoicePrefix, 10).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'GYM'
          : targetGym.invoice_prefix,
      onboarding_completed:
        data.onboardingCompleted !== undefined
          ? data.onboardingCompleted
          : targetGym.onboarding_completed,
      updated_at: new Date().toISOString()
    };

    try {
      const { error: profErr } = await supabase
        .from('profiles')
        .update({
          owner_name: updatedProfile.owner_name,
          phone: updatedProfile.phone,
          updated_at: updatedProfile.updated_at
        })
        .eq('id', currentUser.id);

      if (profErr) {
        throw profErr;
      }

      if (currentGym) {
        const updatePayload: Record<string, any> = {
          gym_name: updatedGym.gym_name,
          address: updatedGym.address,
          phone: updatedGym.phone,
          logo_url: updatedGym.logo_url || null,
          upi_id: updatedGym.upi_id || null,
          currency_symbol: updatedGym.currency_symbol,
          expiry_alert_days: updatedGym.expiry_alert_days,
          terms_note: updatedGym.terms_note || null,
          invoice_prefix: updatedGym.invoice_prefix,
          updated_at: updatedGym.updated_at
        };
        if (data.onboardingCompleted !== undefined) {
          updatePayload.onboarding_completed = data.onboardingCompleted;
        }

        let { error: gymErr } = await supabase
          .from('gyms')
          .update(updatePayload)
          .eq('id', currentGym.id);

        if (
          gymErr &&
          'onboarding_completed' in updatePayload &&
          (String(gymErr.message || '').toLowerCase().includes('onboarding_completed') ||
            String(gymErr.code || '') === 'PGRST204')
        ) {
          const { onboarding_completed: _omit, ...legacyUpdate } = updatePayload;
          const retry = await supabase.from('gyms').update(legacyUpdate).eq('id', currentGym.id);
          gymErr = retry.error;
        }

        if (gymErr) {
          throw gymErr;
        }
      } else {
        const insertPayload: Record<string, any> = {
          id: updatedGym.id,
          owner_id: updatedGym.owner_id,
          gym_name: updatedGym.gym_name,
          address: updatedGym.address,
          phone: updatedGym.phone,
          logo_url: updatedGym.logo_url || null,
          upi_id: updatedGym.upi_id || null,
          currency_symbol: updatedGym.currency_symbol,
          expiry_alert_days: updatedGym.expiry_alert_days,
          terms_note: updatedGym.terms_note || null,
          invoice_prefix: updatedGym.invoice_prefix,
          onboarding_completed: updatedGym.onboarding_completed ?? false,
          created_at: updatedGym.created_at,
          updated_at: updatedGym.updated_at
        };

        let { error: gymErr } = await supabase.from('gyms').insert(insertPayload);

        if (
          gymErr &&
          (String(gymErr.message || '').toLowerCase().includes('onboarding_completed') ||
            String(gymErr.code || '') === 'PGRST204')
        ) {
          const { onboarding_completed: _omit, ...legacyInsert } = insertPayload;
          const retry = await supabase.from('gyms').insert(legacyInsert);
          gymErr = retry.error;
        }

        if (gymErr) {
          throw gymErr;
        }
      }

      if (data.onboardingCompleted === true && typeof sessionStorage !== 'undefined') {
        try {
          sessionStorage.setItem(`gymstax_onboarding_done_${updatedGym.id}`, '1');
        } catch {
          // ignore
        }
      }

      setCurrentUser(updatedProfile);
      setCurrentGym(updatedGym);
      return true;
    } catch (err: any) {
      setErrorMessage(getUserFriendlyErrorMessage(err, 'Failed to update account settings. Please try again.'));
      return false;
    }
  };

  const completeOnboarding = async (): Promise<boolean> => {
    return updateProfileAndGym({ onboardingCompleted: true });
  };

  // 6. DELETE ACCOUNT
  const deleteAccount = async (): Promise<boolean> => {
    if (!currentUser || !currentGym) return false;
    if (!isCloud) {
      setErrorMessage(getSupabaseConfigIssue() || 'Supabase is not configured.');
      return false;
    }

    try {
      const { error: gymDelErr } = await supabase.from('gyms').delete().eq('id', currentGym.id);
      if (gymDelErr) throw gymDelErr;

      const { error: profDelErr } = await supabase.from('profiles').delete().eq('id', currentUser.id);
      if (profDelErr) throw profDelErr;

      isManualLogoutRef.current = true;
      await supabase.auth.signOut().catch(() => {});

      setCurrentUser(null);
      setCurrentGym(null);
      setSubscription(null);
      clearAuthSessionCookies();
      purgeAllUserCacheOnLogout(currentGym.id);
      setAuthScreen('login');
      return true;
    } catch (err: any) {
      setErrorMessage(getUserFriendlyErrorMessage(err, 'Failed to delete account. Please try again.'));
      return false;
    } finally {
      isManualLogoutRef.current = false;
    }
  };

  const active = isSubscriptionActive(subscription);
  const status = getEffectiveSubscriptionStatus(subscription);
  const role: UserRole = currentUser?.role === 'platform_admin' ? 'platform_admin' : 'gym_owner';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        currentGym,
        isAuthenticated: !!currentUser && !!currentGym && authScreen === 'app',
        isLoading,
        authScreen,
        setAuthScreen,
        errorMessage,
        clearError,
        isOnline,
        isCloudConnected: isCloud,

        subscription,
        isSubscriptionActive: active,
        subscriptionStatus: status,
        refreshSubscription,
        refreshUserData,
        userRole: role,

        signUp,
        logIn,
        forgotPassword,
        logOut,
        updateProfileAndGym,
        completeOnboarding,
        deleteAccount
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
