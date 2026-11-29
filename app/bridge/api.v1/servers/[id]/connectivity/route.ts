import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { checkServerConnection } from '@/services/server/server-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Format one-server connectivity responses in the standard bridge API envelope.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Check SSH reachability for one server accessible to the authenticated account.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  const { id } = await params;
  try {
    const status = await checkServerConnection(id, account.accountId);
    return apiResponse({ id, online: status.success, checkedAt: status.checkedAt ?? new Date().toISOString() });
  } catch (cause) {
    const description = cause instanceof Error ? cause.message : 'Unable to check server connectivity.';
    const code = description === 'Server not found.' ? 'servernotfound' : 'serverconnectivityunavailable';
    return apiResponse({ code, description }, code === 'servernotfound' ? 404 : 500);
  }
}
