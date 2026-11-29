import { withServerApi } from '../../../api-route';
import { deleteCertificate, getCertificate } from '@/services/webservices/certificates-service';
import { generateSslCertificate } from '@/services/webservices/nginx/service';

type Context = { params: Promise<{ id: string; certificateId: string }> };

// Read details for one installed certificate.
export async function GET(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, certificateId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'GET', async (server, accountId) => {
    const certificate = await getCertificate(certificateId, server.id, accountId);
    if (!certificate) throw new Error('Certificate not found.');
    return certificate;
  });
}

// Reissue a certificate or complete its DNS validation challenge.
export async function PATCH(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, certificateId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'PATCH', async (server, accountId, body) => {
    const action = body.action;
    if (action !== 'reissue' && action !== 'verify') throw new Error('action must be reissue or verify.');
    const certificate = action === 'reissue' ? await getCertificate(certificateId, server.id, accountId) : null;
    if (action === 'reissue' && !certificate) throw new Error('Certificate not found.');
    const certName = (action === 'verify' && typeof body.name === 'string' ? body.name : certificateId).replace(/\.pem$/, '');
    if (!isSafeCertificateName(certName)) throw new Error('Invalid certificate name.');
    const domainSource = body.domains ?? (certificate?.sans?.length ? certificate.sans : certificate ? [certificate.commonName] : []);
    const domains = normalizeDomains(domainSource);
    const sessionId = action === 'verify' ? (typeof body.sessionId === 'string' ? body.sessionId : '') : `reissue-${Date.now()}`;
    if (!sessionId) throw new Error('sessionId is required to verify a DNS challenge.');
    return generateSslCertificate(server.id, domains, certName, action === 'verify' ? 'finalize-dns' : 'init', sessionId, accountId);
  });
}

// Delete one installed certificate and its Certbot records.
export async function DELETE(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, certificateId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'DELETE', async (server, accountId) => {
    const certificate = await getCertificate(certificateId, server.id, accountId);
    if (!certificate) throw new Error('Certificate not found.');
    return deleteCertificate(certificateId, server.id, accountId);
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
