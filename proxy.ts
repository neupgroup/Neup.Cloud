/*
::neup.documentation::root-auth-proxy
::title Root Auth Proxy

::public

Protects application page routes by verifying the `auth` JWT locally
and redirecting unauthenticated, invalid, or guest sessions to NeupID
authorization.

::public end

::private

Uses `logica.account.auth.verify()` so middleware authorization does not depend
on a browser or server round trip to the account auth endpoint.

::private end

::end
*/

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { buildPublicAppUrl } from '@neup/core/helpers/link/url';
import logica from '@neup/logica';
import { authenticateToken } from '@/services/auth/authentication';

type JwtPayload = {
  aid?: string;
  sid?: string;
  skey?: string;
  nid?: string;
  guest?: boolean | number;
};

const NEUPID_AUTH_START_URL = 'https://neupgroup.com/account/auth/start';

async function verifyJwt(token: string): Promise<JwtPayload | null> {
  const verification = await logica.account.auth.verify(token);
  if (!verification.valid) return null;

  return {
    aid: typeof verification.payload.aid === 'string' ? verification.payload.aid : undefined,
    sid: typeof verification.payload.sid === 'string' ? verification.payload.sid : undefined,
    skey: typeof verification.payload.skey === 'string' ? verification.payload.skey : undefined,
    nid: typeof verification.payload.nid === 'string' ? verification.payload.nid : undefined,
    guest: verification.payload.guest === true
      ? 1
      : verification.payload.guest === false
        ? 0
        : verification.payload.guest,
  };
}

function redirectToNeupStart(request: NextRequest, pathname: string): NextResponse {
  const destination = new URL(NEUPID_AUTH_START_URL);
  destination.searchParams.set(
    'authorizeTo',
    buildPublicAppUrl(request, `${pathname}${request.nextUrl.search}`),
  );
  return NextResponse.redirect(destination);
}

function hasAuthenticatedSession(payload: JwtPayload | null): payload is JwtPayload & { aid: string; nid: string } {
  return Boolean(payload?.aid && payload.nid && payload.guest !== 1 && payload.guest !== true);
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-next-pathname', pathname);

  const pass = () => NextResponse.next({ request: { headers: requestHeaders } });

  if (pathname.startsWith('/bridge')) {
    return pass();
  }

  if (
    pathname.startsWith('/_next')
    || pathname === '/favicon.ico'
    || pathname.startsWith('/.well-known')
  ) {
    return pass();
  }

  const rawToken = request.cookies.get('auth')?.value.trim();
  const authenticatedAccount = await authenticateToken(rawToken);
  const payload = authenticatedAccount
    ? { aid: authenticatedAccount.accountId, nid: authenticatedAccount.neupid }
    : null;

  if (payload?.aid) {
    requestHeaders.set('x-account-id', payload.aid);
  }

  if (!hasAuthenticatedSession(payload)) {
    return redirectToNeupStart(request, pathname);
  }

  return pass();
}

export const config = {
  matcher: [
    '/((?!_next(?:/.*)?|bridge(?:/.*)?|api(?:/.*)?|robots\\.txt$|sitemap\\.xml$|sitemap(?:/.*)?|favicon\\.ico$|humans\\.txt$|\\.well-known(?:/.*)?|.*\\..*).*)',
  ],
};
