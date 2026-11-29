import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getLoggerProjectRecords } from '@/services/logger/logger-service';

// Return logger projects without exposing their ingest credentials.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// List the logger projects available in the web logger.
export async function GET(request: NextRequest) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  try {
    const projects = await getLoggerProjectRecords();
    return apiResponse(projects.map(({ id, name, createdOn }) => ({ id, name, createdOn: createdOn.toISOString() })));
  } catch (cause) {
    return apiResponse({ code: 'loggerprojectsunavailable', description: cause instanceof Error ? cause.message : 'Unable to load logger projects.' }, 500);
  }
}
