import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getServerResourceUsage } from '@/services/server/server-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Return live resource usage for a server the authenticated account can access.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await authenticateRequest(request);
  if (!account) return NextResponse.json({ status: false, error: { code: 'authenticationrequired', description: 'Authentication required.' } }, { status: 401, headers: { 'Cache-Control': 'no-store' } });

  const { id } = await params;
  const usage = await getServerResourceUsage(id, account.accountId);
  if ('error' in usage) return NextResponse.json({ status: false, error: { code: 'usageunavailable', description: usage.error } }, { status: 400, headers: { 'Cache-Control': 'no-store' } });

  return NextResponse.json({ status: true, result: usage }, { headers: { 'Cache-Control': 'no-store' } });
}
