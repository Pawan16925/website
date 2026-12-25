/**
 * Member Portal URL & Token Helpers
 */

export function getMemberPortalUrl(portalToken?: string): string {
  if (!portalToken) return '';
  const configuredBaseUrl =
    (import.meta.env.VITE_APP_URL as string) ||
    'https://gym.staxtech.in';
  const cleanBase = configuredBaseUrl.replace(/\/+$/, '');
  return `${cleanBase}/member/${portalToken}`;
}

export function extractPortalToken(): string | null {
  if (typeof window === 'undefined' || !window.location) return null;

  const pathname = window.location.pathname;

  // 1. Check pathname: `/member/<token>` or `/portal/<token>`
  const pathMatch = pathname.match(/\/(?:member|portal)\/([a-zA-Z0-9_-]+)/i);
  if (pathMatch && pathMatch[1]) return pathMatch[1];

  // If path is `/member` or `/portal` with no token, return sentinel to show invalid pass screen
  if (/^\/(?:member|portal)(?:\/)?$/i.test(pathname)) {
    return '__invalid_token__';
  }

  // 2. Check query parameter: `?portal=<token>` or `?member=<token>` or `?token=<token>`
  const params = new URLSearchParams(window.location.search);
  const paramToken = params.get('portal') || params.get('member') || params.get('token');
  if (paramToken) return paramToken;

  // 3. Check hash route: `#/member/<token>` or `#/portal/<token>`
  const hash = window.location.hash;
  const hashMatch = hash.match(/#\/(?:member|portal)\/([a-zA-Z0-9_-]+)/i);
  if (hashMatch && hashMatch[1]) return hashMatch[1];

  return null;
}
