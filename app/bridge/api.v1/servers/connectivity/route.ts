import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { checkServersConnectionStatuses } from '@/services/server/server-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Format connectivity checks in the standard bridge API response envelope.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Check SSH reachability for the authenticated account's accessible servers.
export async function GET(request: NextRequest) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  try {
    return apiResponse(await checkServersConnectionStatuses(account.accountId));
  } catch (cause) {
    return apiResponse({ code: 'serverconnectivityunavailable', description: cause instanceof Error ? cause.message : 'Unable to check server connectivity.' }, 500);
  }
}
