import { withServerApi } from '../../api-route';
import { getCertificates } from '@/services/webservices/certificates-service';
import { generateSslCertificate } from '@/services/webservices/nginx/service';

// List SSL certificates installed on the authorized server.
export async function GET(request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) {
  return withServerApi(request, context.params, 'GET', (server, accountId) => getCertificates(server.id, accountId));
}

// Issue a certificate for the submitted domains, returning DNS challenge details for wildcards.
export async function POST(request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) {
  return withServerApi(request, context.params, 'POST', async (server, accountId, body) => {
    const domains = normalizeDomains(body.domains);
    const configName = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : domains[0].replace(/^\*\./, '');
    if (!isSafeCertificateName(configName)) throw new Error('name must use letters, numbers, dots, underscores, or hyphens.');
    const action = body.action === 'verify' ? 'finalize-dns' : 'init';
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : undefined;
    return generateSslCertificate(server.id, domains, configName, action, sessionId, accountId);
  });
}

// Normalize and validate domain names before passing them to Certbot.
function normalizeDomains(input: unknown): string[] {
  const values = Array.isArray(input) ? input : typeof input === 'string' ? input.split(/[\n,\s]+/) : [];
  const domains = [...new Set(values.map((value) => typeof value === 'string' ? value.trim().toLowerCase() : '').filter(Boolean))];
  const validDomain = /^\*?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
  if (!domains.length || domains.some((domain) => !validDomain.test(domain))) throw new Error('domains must contain valid domain names.');
  return domains;
}

// Restrict the certificate label to safe filename characters.
function isSafeCertificateName(name: string) {
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(name) && !name.includes('..');
}
