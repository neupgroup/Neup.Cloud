import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getDomains } from '@/services/domains/domains-service';

// Format a domain API response using the shared bridge envelope.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// List managed domains for an authenticated account.
export async function GET(request: NextRequest) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  try {
    return apiResponse(await getDomains());
  } catch (cause) {
    return apiResponse({ code: 'domainsunavailable', description: cause instanceof Error ? cause.message : 'Unable to load domains.' }, 500);
  }
}
