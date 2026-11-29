import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getStatus } from '@/services/server/status';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Return the same tracked server metrics used by the web status dashboard.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await authenticateRequest(request);
  if (!account) return NextResponse.json({ status: false, error: { code: 'authenticationrequired', description: 'Authentication required.' } }, { status: 401, headers: { 'Cache-Control': 'no-store' } });

  const { id } = await params;
  const result = await getStatus(id, Date.now(), 60, account.accountId);
  if (result.error || !result.data) {
    return NextResponse.json({ status: false, error: { code: 'statusunavailable', description: result.error || 'Server status is unavailable.' } }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  return NextResponse.json({ status: true, result: result.data }, { headers: { 'Cache-Control': 'no-store' } });
}
