import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { checkDomain } from '@/services/domains/domains-service';

// Format a domain API response using the shared bridge envelope.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Search domain name suggestions through the existing domain service.
export async function GET(request: NextRequest) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  const query = new URL(request.url).searchParams.get('query')?.trim();
  if (!query) return apiResponse({ code: 'domainqueryrequired', description: 'A domain search query is required.' }, 400);

  try {
    return apiResponse(await checkDomain(query));
  } catch (cause) {
    return apiResponse({ code: 'domainsearchunavailable', description: cause instanceof Error ? cause.message : 'Unable to search domain names.' }, 500);
  }
}
