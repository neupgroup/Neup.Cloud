import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/authentication';
import { getDomain, getDomainDNSRecords, getDomainNameservers } from '@/services/domains/domains-service';

type Context = { params: Promise<{ id: string }> };

// Format a domain API response using the shared bridge envelope.
function apiResponse(result: unknown, status = 200) {
  return NextResponse.json({ status: status < 400, ...(status < 400 ? { result } : { error: result }) }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Load a managed domain and its public DNS configuration.
export async function GET(request: NextRequest, context: Context) {
  const account = await authenticateRequest(request);
  if (!account) return apiResponse({ code: 'authenticationrequired', description: 'Authentication required.' }, 401);

  try {
    const { id } = await context.params;
    const domain = await getDomain(id);
    if (!domain) return apiResponse({ code: 'domainnotfound', description: 'Domain not found.' }, 404);
    const [dnsRecords, nameservers] = await Promise.all([getDomainDNSRecords(id), getDomainNameservers(id)]);
    return apiResponse({ domain, dnsRecords, nameservers });
  } catch (cause) {
    return apiResponse({ code: 'domaindetailsunavailable', description: cause instanceof Error ? cause.message : 'Unable to load domain details.' }, 500);
  }
}
