import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getProjectLoggerActivityRecords, getLoggerProjectRecord } from '@/services/logger/logger-service';

type Context = { params: Promise<{ projectId: string }> };

// Return logger project activity in the standard API envelope.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Load one page of activity for a logger project.
export async function GET(request: NextRequest, context: Context) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  try {
    const { projectId } = await context.params;
    const project = await getLoggerProjectRecord(projectId);
    if (!project) return apiResponse({ code: 'loggerprojectnotfound', description: 'Logger project not found.' }, 404);

    const url = new URL(request.url);
    const page = Math.max(1, Math.floor(Number(url.searchParams.get('page')) || 1));
    const requestedPageSize = Math.floor(Number(url.searchParams.get('pageSize')) || 25);
    const pageSize = Math.min(Math.max(1, requestedPageSize), 50);
    return apiResponse(await getProjectLoggerActivityRecords(projectId, page, pageSize));
  } catch (cause) {
    return apiResponse({ code: 'loggerlogsunavailable', description: cause instanceof Error ? cause.message : 'Unable to load logger activity.' }, 500);
  }
}
