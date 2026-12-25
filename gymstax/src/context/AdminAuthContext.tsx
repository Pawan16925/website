import React, { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import { supabase, isSupabaseConfigured, getSupabaseConfigIssue } from '../lib/supabase';
import { UserProfile } from '../types';
import { setAuthSessionCookies, clearAuthSessionCookies } from '../utils/cookieManager';
import { getUserFriendlyErrorMessage } from '../utils/errorHandler';
import { SlidingWindowRateLimiter } from '../utils/resilience';

const adminLoginLimiter = new SlidingWindowRateLimiter(6, 60000);

interface AdminAuthContextType {
  adminUser: UserProfile | null;
  isAdminAuthenticated: boolean;
  isAdminLoading: boolean;
  isCheckingSession: boolean;
  isLoggingIn: boolean;
  adminError: string | null;
  adminLogin: (email: string, password: string) => Promise<boolean>;
  adminLogout: () => Promise<void>;
  clearAdminError: () => void;
  // 10-Minute Inactivity Auto-Logout
  inactivityWarning: boolean;
  inactivitySecondsLeft: number;
  resetInactivityTimer: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
const WARNING_WINDOW_MS = 2 * 60 * 1000; // Show warning 2 minutes before logout

export const AdminAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [adminUser, setAdminUser] = useState<UserProfile | null>(null);
  const [isAdminLoading, setIsAdminLoading] = useState<boolean>(true);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Inactivity auto-logout states
  const [inactivityWarning, setInactivityWarning] = useState<boolean>(false);
  const [inactivitySecondsLeft, setInactivitySecondsLeft] = useState<number>(120);

  const lastActivityRef = useRef<number>(Date.now());
  const timerIntervalRef = useRef<any>(null);

  const clearAdminError = () => setAdminError(null);

  // Logout admin session and redirect to /admin/login
  const adminLogout = useCallback(async () => {
    setIsAdminLoading(true);
    setInactivityWarning(false);
    try {
      if (isSupabaseConfigured()) {
        await supabase.auth.signOut().catch(() => {});
      }
      clearAuthSessionCookies();
      setAdminUser(null);
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/admin/login');
      }
    } finally {
      setIsAdminLoading(false);
    }
  }, []);

  // Reset inactivity timer on user action
  const resetInactivityTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    setInactivityWarning(false);
    setInactivitySecondsLeft(120);
  }, []);

  // Set up activity event listeners
  useEffect(() => {
    if (!adminUser) return;

    const handleUserActivity = () => {
      if (!inactivityWarning) {
        lastActivityRef.current = Date.now();
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach((ev) => window.addEventListener(ev, handleUserActivity, { passive: true }));

    timerIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const timeLeftMs = INACTIVITY_TIMEOUT_MS - elapsed;

      if (timeLeftMs <= 0) {
        clearInterval(timerIntervalRef.current);
        void adminLogout();
      } else if (timeLeftMs <= WARNING_WINDOW_MS) {
        setInactivityWarning(true);
        setInactivitySecondsLeft(Math.max(0, Math.ceil(timeLeftMs / 1000)));
      } else {
        setInactivityWarning(false);
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleUserActivity));
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [adminUser, inactivityWarning, adminLogout]);

  // Session verification on mount / refresh
  useEffect(() => {
    let isMounted = true;

    const verifySession = async () => {
      if (!isSupabaseConfigured()) {
        if (isMounted) {
          setAdminUser(null);
          setIsCheckingSession(false);
          setIsAdminLoading(false);
        }
        return;
      }

      try {
        const {
          data: { session },
          error: sessErr
        } = await supabase.auth.getSession();

        if (sessErr) {
          throw sessErr;
        }

        if (session?.user && isMounted) {
          const { data: profile, error: profErr } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();

          if (profErr) {
            throw profErr;
          }

          const emailLower = (session.user.email || '').trim().toLowerCase();
          // SECURITY: Only trust server-signed app_metadata or authoritative DB profile/RPC — never user_metadata or email string alone.
          const appRole = session.user.app_metadata?.role;
          let isPlatformAdmin =
            appRole === 'platform_admin' ||
            profile?.role === 'platform_admin';

          if (!isPlatformAdmin) {
            const { data: rpcAdmin, error: rpcErr } = await supabase.rpc('is_platform_admin');
            if (!rpcErr && rpcAdmin === true) {
              isPlatformAdmin = true;
            }
          }

          if (isPlatformAdmin) {
            if (isMounted) {
              setAdminUser(
                profile
                  ? { ...profile, role: 'platform_admin' }
                  : {
                      id: session.user.id,
                      owner_name: session.user.user_metadata?.owner_name || 'Platform Admin',
                      email: emailLower,
                      phone: '8816925215',
                      role: 'platform_admin',
                      created_at: session.user.created_at,
                      updated_at: new Date().toISOString()
                    }
              );
              lastActivityRef.current = Date.now();
            }
          } else if (isMounted) {
            setAdminUser(null);
          }
        } else if (isMounted) {
          setAdminUser(null);
        }
      } catch (err) {
        console.error('Admin session restore error:', err);
        if (isMounted) {
          setAdminUser(null);
          setAdminError(getUserFriendlyErrorMessage(err, 'Unable to verify administrator session.'));
        }
      } finally {
        if (isMounted) {
          setIsCheckingSession(false);
          setIsAdminLoading(false);
        }
      }
    };

    void verifySession();
    return () => {
      isMounted = false;
    };
  }, []);

  // Strict Admin Login
  const adminLogin = async (email: string, password: string): Promise<boolean> => {
    setAdminError(null);

    if (!isSupabaseConfigured()) {
      setAdminError(
        getSupabaseConfigIssue() || 'Supabase is not configured. Please check your .env settings.'
      );
      return false;
    }

    const rateCheck = adminLoginLimiter.tryConsume();
    if (!rateCheck.allowed) {
      setAdminError(`Too many login attempts. Please wait ${Math.ceil(rateCheck.retryAfterMs / 1000)}s and try again.`);
      return false;
    }

    setIsLoggingIn(true);
    const cleanEmail = email.trim().toLowerCase();

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (error) {
        console.warn('Admin signInWithPassword error:', error.message);

        if (error.message.toLowerCase().includes('database error querying schema')) {
          setAdminError(
            'Database Schema Error: Supabase Auth encountered NULL token values in auth.users. Please run the updated create_admin.sql script in your Supabase SQL Editor to repair the auth tables.'
          );
          return false;
        }

        if (error.message === 'Invalid login credentials') {
          let rpcData: any = null;
          try {
            const { data: statusData } = await supabase.rpc('check_admin_account_status', {
              p_email: cleanEmail
            });
            rpcData = statusData;
          } catch (e) {
            console.warn('RPC check_admin_account_status error:', e);
          }

          if (rpcData && typeof rpcData === 'object') {
            if (!rpcData.exists) {
              setAdminError(
                `Account Not Found: No account found for "${cleanEmail}". Run the create_admin.sql script in Supabase SQL Editor.`
              );
            } else if (rpcData.confirmed === false) {
              setAdminError(
                `Email Not Confirmed: The account "${cleanEmail}" exists, but its email is not confirmed in Supabase Auth.`
              );
            } else if (rpcData.role !== 'platform_admin') {
              setAdminError(
                `Access Denied: Account "${cleanEmail}" is registered with role "${rpcData.role || 'gym_owner'}". Run create_admin.sql to grant it the 'platform_admin' role.`
              );
            } else {
              setAdminError(
                `Incorrect Password: The password entered is incorrect for administrator account "${cleanEmail}".`
              );
            }
          } else {
            setAdminError(
              `Invalid Login Credentials: No matching account or incorrect password for "${cleanEmail}".`
            );
          }
          return false;
        }

        if (error.message.toLowerCase().includes('email not confirmed')) {
          setAdminError(`Email Not Confirmed: Please verify email for "${cleanEmail}" in Supabase Auth.`);
          return false;
        }

        setAdminError(getUserFriendlyErrorMessage(error, 'Unable to sign in to Admin Portal.'));
        return false;
      }

      if (!data.user) {
        setAdminError('Administrator authentication failed: No user returned.');
        return false;
      }

      // SECURITY: Verify platform_admin strictly via server-signed app_metadata, DB profile, or SECURITY DEFINER RPC
      const appRole = data.user.app_metadata?.role;

      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profErr) {
        throw profErr;
      }

      let dbAdminConfirmed = false;
      const { data: rpcAdmin, error: rpcErr } = await supabase.rpc('is_platform_admin');
      if (!rpcErr && rpcAdmin === true) {
        dbAdminConfirmed = true;
      }

      const isPlatformAdmin =
        appRole === 'platform_admin' ||
        profile?.role === 'platform_admin' ||
        dbAdminConfirmed;

      if (!isPlatformAdmin) {
        await supabase.auth.signOut().catch(() => {});
        setAdminUser(null);
        setAdminError(
          `ACCESS DENIED: Account "${cleanEmail}" is registered as a Gym Owner ("${profile?.role || 'gym_owner'}"). Only authorized GymStax platform administrators can access the Admin Dashboard.`
        );
        return false;
      }

      const resolvedAdmin: UserProfile = {
        id: data.user.id,
        owner_name: profile?.owner_name || data.user.user_metadata?.owner_name || 'Platform Admin',
        email: cleanEmail,
        phone: profile?.phone || data.user.user_metadata?.phone || '8816925215',
        role: 'platform_admin',
        created_at: profile?.created_at || data.user.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      setAdminUser(resolvedAdmin);
      setAuthSessionCookies(data.user.id, data.session?.expires_at);
      lastActivityRef.current = Date.now();
      return true;
    } catch (err: any) {
      setAdminError(getUserFriendlyErrorMessage(err, 'Administrator sign-in failed. Please try again.'));
      return false;
    } finally {
      setIsLoggingIn(false);
      setIsAdminLoading(false);
    }
  };

  return (
    <AdminAuthContext.Provider
      value={{
        adminUser,
        isAdminAuthenticated: !!adminUser && adminUser.role === 'platform_admin',
        isAdminLoading,
        isCheckingSession,
        isLoggingIn,
        adminError,
        adminLogin,
        adminLogout,
        clearAdminError,
        inactivityWarning,
        inactivitySecondsLeft,
        resetInactivityTimer
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = (): AdminAuthContextType => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
};
