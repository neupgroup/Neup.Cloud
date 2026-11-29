import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getAuthorizedServer } from '@/app/bridge/mcp.v1/servers/single/_server';

type Params = Promise<{ id: string }>;
type ServerContext = { id: string; publicIp: string; username: string; privateKey: string | null };
type Body = Record<string, unknown>;
type Operation = (server: ServerContext, accountId: string, body: Body, url: URL) => Promise<unknown>;

// Return service results using the API response envelope.
function response(result: unknown, statusCode = 200) {
  return NextResponse.json({ status: statusCode < 400, ...(statusCode < 400 ? { result } : { error: result }) }, { status: statusCode, headers: { 'Cache-Control': 'no-store' } });
}

// Parse a JSON body when the HTTP method supports one.
async function parseBody(request: NextRequest) {
  try {
    const value = await request.json();
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Body : {};
  } catch {
    return {};
  }
}

// Authenticate, authorize the server, call its service, and format the response.
export async function withServerApi(request: NextRequest, params: Params, method: string, operation: Operation) {
  const account = await authenticateRequest(request);
  if (!account) return response({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  let server: ServerContext;
  try {
    const { id } = await params;
    server = await getAuthorizedServer(id, account.accountId);
  } catch (cause) {
    return response({ code: 'serveraccessdenied', description: cause instanceof Error ? cause.message : 'Server access denied.' }, 403);
  }

  try {
    const body = method === 'GET' ? {} : await parseBody(request);
    const result = await operation(server, account.accountId, body, new URL(request.url));
    if (result && typeof result === 'object' && 'error' in result) {
      const error = (result as { error?: unknown }).error;
      if (typeof error === 'string' && error) return response({ code: 'servicefailed', description: error }, 400);
    }
    return response(result);
  } catch (cause) {
    return response({ code: 'serverrequestfailed', description: cause instanceof Error ? cause.message : 'Server request failed.' }, 400);
  }
}
