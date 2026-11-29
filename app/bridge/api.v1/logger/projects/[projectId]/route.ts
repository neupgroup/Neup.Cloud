import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getLoggerProjectRecord } from '@/services/logger/logger-service';

type Context = { params: Promise<{ projectId: string }> };

// Return one logger project and its credentials to an authenticated account.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Load project configuration for the Expo logger details screen.
export async function GET(request: NextRequest, context: Context) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  try {
    const { projectId } = await context.params;
    const project = await getLoggerProjectRecord(projectId);
    if (!project) return apiResponse({ code: 'loggerprojectnotfound', description: 'Logger project not found.' }, 404);

    return apiResponse({
      id: project.id,
      name: project.name,
      createdOn: project.createdOn.toISOString(),
      ingestKey: project.ingestKey,
      allowLocalhostErrors: project.allowLocalhostErrors,
      allowWithoutOrigin: project.allowWithoutOrigin,
      allowedErrorDomains: project.allowedErrorDomains,
      errorsPerMinute: project.errorsPerMinute,
      errorsPerTenMinutes: project.errorsPerTenMinutes,
    });
  } catch (cause) {
    return apiResponse({ code: 'loggerprojectunavailable', description: cause instanceof Error ? cause.message : 'Unable to load logger project details.' }, 500);
  }
}
