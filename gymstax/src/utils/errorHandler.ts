import { getSupabaseConfigIssue } from '../lib/supabaseConfig';
import { getConnectivityStatus } from './networkMonitor';
import { logger } from './logger';

/**
 * Centralized Error Handler for GymStax
 * Translates raw technical database, Supabase, network, and runtime errors
 * into clear, user-friendly messages without misclassifying server, auth, or
 * configuration failures as "No internet connection".
 */

export type ErrorCategory =
  | 'config'
  | 'timeout'
  | 'aborted'
  | 'network'
  | 'auth'
  | 'permission'
  | 'conflict'
  | 'rate_limit'
  | 'server'
  | 'validation'
  | 'unknown';

export interface ErrorDetails {
  userMessage: string;
  category: ErrorCategory;
  isNetworkError: boolean;
  isAuthOrSecurityError: boolean;
  isConfigError: boolean;
  originalError?: unknown;
}

/**
 * Checks whether GymStax currently sees verified connectivity.
 */
export function isDeviceOnline(): boolean {
  return getConnectivityStatus().isOnline;
}

/**
 * Internal logger that emits structured JSON with automatic secret redaction.
 */
export function logInternalError(context: string, error: unknown): void {
  const correlationId =
    error && typeof error === 'object' ? String((error as any).correlationId || '') || undefined : undefined;
  logger.error(context, 'Handled application error', { error }, correlationId);
}

export function classifyError(
  error: unknown,
  fallback: string = 'Something went wrong. Please try again.'
): ErrorDetails {
  let rawMessage = '';
  let rawCode = '';
  let rawName = '';
  let rawStatus = '';

  if (typeof error === 'string') {
    rawMessage = error;
  } else if (error && typeof error === 'object') {
    const errObj = error as Record<string, any>;
    rawMessage = String(errObj.message || errObj.error_description || errObj.details || errObj.hint || '');
    rawCode = String(errObj.code || '');
    rawName = String(errObj.name || '');
    rawStatus = errObj.status !== undefined && errObj.status !== null ? String(errObj.status) : '';
  }

  const msgLower = rawMessage.toLowerCase();
  const codeLower = rawCode.toLowerCase();
  const nameLower = rawName.toLowerCase();
  const statusLower = rawStatus.toLowerCase();

  const makeResult = (
    userMessage: string,
    category: ErrorCategory,
    flags?: Partial<Pick<ErrorDetails, 'isNetworkError' | 'isAuthOrSecurityError' | 'isConfigError'>>
  ): ErrorDetails => ({
    userMessage,
    category,
    isNetworkError: Boolean(flags?.isNetworkError),
    isAuthOrSecurityError: Boolean(flags?.isAuthOrSecurityError),
    isConfigError: Boolean(flags?.isConfigError),
    originalError: error
  });

  // 1. Supabase Configuration & API Key errors (must run before generic 401/network checks)
  if (
    codeLower === 'supabase_not_configured' ||
    msgLower.includes('supabase url is missing') ||
    msgLower.includes('supabase api key is missing') ||
    msgLower.includes('unconfigured.supabase.invalid') ||
    msgLower.includes('placeholder-url.supabase.co')
  ) {
    return makeResult(
      getSupabaseConfigIssue() ||
        'Supabase is not configured. Please check VITE_SUPABASE_URL and your API key in .env.',
      'config',
      { isConfigError: true }
    );
  }

  if (
    codeLower === 'unauthorized_invalid_api_key' ||
    codeLower === 'unauthorized_missing_api_key' ||
    msgLower.includes('invalid api key') ||
    msgLower.includes('no api key found')
  ) {
    return makeResult(
      'Supabase API key is invalid or missing. Please verify VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY in .env.',
      'config',
      { isConfigError: true }
    );
  }

  // 1b. Circuit breaker / client rate-limit guards
  if (codeLower === 'circuit_open' || nameLower === 'circuitbreakeropenerror') {
    return makeResult(
      rawMessage || 'Service temporarily paused due to repeated failures. Please try again in a few seconds.',
      'server',
      { isNetworkError: true }
    );
  }

  if (codeLower === 'rate_limited') {
    return makeResult(
      rawMessage || 'Too many attempts. Please wait a moment and try again.',
      'rate_limit'
    );
  }

  // 2. Timeout errors (must run before abort/network checks)
  if (
    nameLower === 'timeouterror' ||
    codeLower === 'request_timeout' ||
    codeLower === '504' ||
    statusLower === '504' ||
    msgLower.includes('timed out') ||
    msgLower.includes('timeout')
  ) {
    return makeResult(
      'Request timed out. The server took too long to respond. Please try again.',
      'timeout',
      { isNetworkError: true }
    );
  }

  // 3. Caller-initiated abort (not an internet connectivity failure)
  if (
    nameLower === 'aborterror' ||
    msgLower.includes('operation was aborted') ||
    msgLower.includes('user aborted') ||
    msgLower.includes('signal is aborted')
  ) {
    return makeResult('Request was cancelled. Please try again.', 'aborted');
  }

  // 4. Transport / Network connectivity errors
  if (
    codeLower === 'network_error' ||
    codeLower === 'fetch_error' ||
    msgLower.includes('failed to fetch') ||
    msgLower.includes('networkerror') ||
    msgLower.includes('network request failed') ||
    msgLower.includes('net::err') ||
    msgLower.includes('load failed') ||
    msgLower.includes('connection refused') ||
    msgLower.includes('connection reset') ||
    msgLower.includes('err_name_not_resolved') ||
    msgLower.includes('enotfound') ||
    msgLower.includes('no internet connection')
  ) {
    const browserSaysOffline =
      typeof navigator !== 'undefined' &&
      typeof navigator.onLine === 'boolean' &&
      navigator.onLine === false;
    const monitorStatus = getConnectivityStatus().status;

    if (browserSaysOffline || monitorStatus === 'offline') {
      return makeResult(
        'No internet connection. Please check your internet and try again.',
        'network',
        { isNetworkError: true }
      );
    }

    return makeResult(
      'Unable to reach the GymStax server. Your device appears connected, so this may be a DNS, firewall, CORS, or temporary service issue. Please try again.',
      'network',
      { isNetworkError: true }
    );
  }

  // 5. Rate limiting
  if (
    codeLower === '429' ||
    statusLower === '429' ||
    codeLower === 'over_request_rate_limit' ||
    msgLower.includes('too many requests') ||
    msgLower.includes('rate limit')
  ) {
    return makeResult('Too many requests. Please wait a moment and try again.', 'rate_limit');
  }

  // 6. Supabase / Postgres Database Unique Constraint Violations (23505)
  if (codeLower === '23505' || msgLower.includes('duplicate key') || msgLower.includes('unique constraint')) {
    if (msgLower.includes('phone') || msgLower.includes('members_phone')) {
      return makeResult('A member with this phone number already exists.', 'conflict');
    }
    if (msgLower.includes('receipt') || msgLower.includes('receipt_number') || msgLower.includes('uq_gym_receipt')) {
      return makeResult('A payment receipt with this number already exists.', 'conflict');
    }
    if (msgLower.includes('plan') || msgLower.includes('uq_gym_plan_name')) {
      return makeResult('A membership plan with this name already exists.', 'conflict');
    }
    if (msgLower.includes('member_id') || msgLower.includes('uq_gym_member_id')) {
      return makeResult('A member with this Member ID already exists.', 'conflict');
    }
    if (msgLower.includes('users_email') || (msgLower.includes('profiles') && msgLower.includes('email'))) {
      return makeResult('An account with this email address already exists. Please log in instead.', 'conflict');
    }
    if (msgLower.includes('members') && msgLower.includes('email')) {
      return makeResult('A member record with this email address already exists.', 'conflict');
    }
    return makeResult('A record with this information already exists.', 'conflict');
  }

  // 7. Supabase / Postgres Foreign Key Violations (23503)
  if (codeLower === '23503' || msgLower.includes('violates foreign key')) {
    return makeResult('Unable to complete request because a related item was not found.', 'validation');
  }

  // 8. Row Level Security / Permission Denied (42501 / 403)
  if (
    codeLower === '42501' ||
    statusLower === '403' ||
    msgLower.includes('permission denied') ||
    msgLower.includes('row-level security') ||
    msgLower.includes('not authorized')
  ) {
    return makeResult(
      'You do not have permission to perform this action. Please log in again.',
      'permission',
      { isAuthOrSecurityError: true }
    );
  }

  // 9. Authentication specific mappings
  if (msgLower.includes('invalid login credentials') || codeLower === 'invalid_credentials') {
    return makeResult(
      'Incorrect email or password. Please try again.',
      'auth',
      { isAuthOrSecurityError: true }
    );
  }

  if (msgLower.includes('email not confirmed') || codeLower === 'email_not_confirmed') {
    return makeResult(
      'Please confirm your email address before logging in.',
      'auth',
      { isAuthOrSecurityError: true }
    );
  }

  if (
    msgLower.includes('user already registered') ||
    msgLower.includes('already registered') ||
    codeLower === 'user_already_exists' ||
    (msgLower.includes('user') && msgLower.includes('already exists'))
  ) {
    return makeResult('An account with this email already exists. Please log in instead.', 'conflict');
  }

  if (msgLower.includes('unable to validate email') || msgLower.includes('invalid format')) {
    return makeResult('Please enter a valid email address.', 'validation');
  }

  if (msgLower.includes('user not found') || codeLower === 'user_not_found') {
    return makeResult('No account found with this email address.', 'auth');
  }

  if (msgLower.includes('password should be at least') || msgLower.includes('password is too short')) {
    return makeResult('Password must be at least 6 characters long.', 'validation');
  }

  if (
    msgLower.includes('jwt expired') ||
    msgLower.includes('session expired') ||
    msgLower.includes('token expired') ||
    msgLower.includes('invalid jwt') ||
    codeLower === 'refresh_token_not_found' ||
    codeLower === '401' ||
    statusLower === '401'
  ) {
    return makeResult(
      'Your session has expired. Please log in again.',
      'auth',
      { isAuthOrSecurityError: true }
    );
  }

  // 10. Server 5xx errors
  if (
    statusLower === '500' ||
    statusLower === '502' ||
    statusLower === '503' ||
    codeLower === '500' ||
    codeLower === '502' ||
    codeLower === '503' ||
    msgLower.includes('service unavailable') ||
    msgLower.includes('bad gateway')
  ) {
    return makeResult(
      'GymStax server is temporarily unavailable. Please try again in a moment.',
      'server'
    );
  }

  // 11. Filter out raw technical SQL / Postgres jargon
  const isTechnicalError =
    msgLower.includes('postgres') ||
    msgLower.includes('supabase') ||
    msgLower.includes('schema') ||
    msgLower.includes('column') ||
    msgLower.includes('syntax error') ||
    msgLower.includes('null value') ||
    msgLower.includes('relation') ||
    msgLower.includes('pgrst') ||
    msgLower.includes('table') ||
    msgLower.includes('sql') ||
    msgLower.includes('violates') ||
    msgLower.includes('constraint') ||
    msgLower.includes('stack') ||
    rawMessage.includes('at ') ||
    rawMessage.includes('.ts:') ||
    rawMessage.includes('.js:');

  if (isTechnicalError) {
    return makeResult(fallback, 'unknown');
  }

  // 12. Clean human-readable message
  if (rawMessage.length > 0 && rawMessage.length < 160 && !rawMessage.includes('{') && !rawMessage.includes('}')) {
    return makeResult(rawMessage, 'unknown');
  }

  return makeResult(fallback, 'unknown');
}

export function isAuthOrSecurityError(error: unknown): boolean {
  const details = classifyError(error);
  return details.isAuthOrSecurityError || details.isConfigError;
}

/**
 * Translates any error (Supabase error, Error instance, network error, or string)
 * into a safe, human-readable user-facing string.
 */
export function getUserFriendlyErrorMessage(
  error: unknown,
  fallback: string = 'Something went wrong. Please try again.'
): string {
  logInternalError('ErrorHandler', error);
  return classifyError(error, fallback).userMessage;
}
