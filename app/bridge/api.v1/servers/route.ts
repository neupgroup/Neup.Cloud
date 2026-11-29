import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getServers } from '@/services/server/server-service';

// Format server list responses in the shared bridge API envelope.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// List servers accessible to the authenticated account.
export async function GET(request: NextRequest) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  try {
    return apiResponse(await getServers(account.accountId));
  } catch (cause) {
    return apiResponse({ code: 'serversunavailable', description: cause instanceof Error ? cause.message : 'Unable to load servers.' }, 500);
  }
}
