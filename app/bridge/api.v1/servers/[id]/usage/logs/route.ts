import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getServerUsageLogs, type ServerUsageMetric } from '@/services/server/status/status-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SUPPORTED_METRICS: ServerUsageMetric[] = ['cpu', 'ram', 'network', 'temperature'];

// Return selected historical server usage metrics for an authenticated server.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await authenticateRequest(request);
  if (!account) {
    return NextResponse.json(
      { status: false, error: { code: 'authenticationrequired', description: 'Authentication required.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const query = request.nextUrl.searchParams;
  const requestedMetrics = query.get('metrics')?.split(',').map((metric) => metric.trim()).filter(Boolean) ?? [];
  const metrics = requestedMetrics.length > 0 ? requestedMetrics : ['cpu', 'ram', 'network', 'temperature'];
  if (metrics.some((metric) => !SUPPORTED_METRICS.includes(metric as ServerUsageMetric))) {
    return NextResponse.json(
      { status: false, error: { code: 'invalidmetrics', description: `Supported metrics: ${SUPPORTED_METRICS.join(', ')}.` } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const endTimeQuery = query.get('endTime');
  const durationQuery = query.get('durationMinutes');
  const endTime = endTimeQuery === null ? undefined : Number(endTimeQuery);
  const durationMinutes = durationQuery === null ? 60 : Number(durationQuery);
  if ((endTimeQuery !== null && !Number.isFinite(endTime)) || !Number.isInteger(durationMinutes)) {
    return NextResponse.json(
      { status: false, error: { code: 'invalidtimerange', description: 'endTime must be epoch milliseconds and durationMinutes must be an integer.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { id } = await params;
  const result = await getServerUsageLogs(id, {
    metrics: metrics as ServerUsageMetric[],
    endTime,
    durationMinutes,
  }, account.accountId);

  if (result.error || !result.data) {
    return NextResponse.json(
      { status: false, error: { code: 'usagelogsunavailable', description: result.error || 'Usage history is unavailable.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json({ status: true, result: result.data }, { headers: { 'Cache-Control': 'no-store' } });
}
