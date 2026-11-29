const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type ManagedDomain = {
  id: string;
  name: string;
  status: 'pending' | 'active' | 'error';
  addedAt: string;
  verificationCode?: string;
  verified?: boolean;
};

export type DomainDnsRecord = { id: string; type: string; name: string; value: string; ttl: number };
export type DomainDetails = { domain: ManagedDomain; dnsRecords: DomainDnsRecord[]; nameservers: string[] };
export type DomainSearchResult = { name: string; isAvailable: boolean; price: number; tld: string };

type ApiResponse<T> = { result?: T; error?: { description?: string } };

// Fetch the authenticated account's managed domains.
export async function getManagedDomains(token: string): Promise<ManagedDomain[]> {
  return requestDomainsApi<ManagedDomain[]>(token, '/domains');
}

// Fetch a domain and its DNS configuration from the domain details API.
export async function getManagedDomain(token: string, domainId: string): Promise<DomainDetails> {
  return requestDomainsApi<DomainDetails>(token, `/domains/${encodeURIComponent(domainId)}`);
}

// Search available domain name suggestions for one query.
export async function searchDomains(token: string, query: string): Promise<DomainSearchResult[]> {
  const params = new URLSearchParams({ query });
  return requestDomainsApi<DomainSearchResult[]>(token, `/domains/search?${params}`);
}

// Send an authenticated request to a domain endpoint and unwrap its API response.
async function requestDomainsApi<T>(token: string, path: string): Promise<T> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as ApiResponse<T>;
  if (!response.ok || payload.result === undefined) throw new Error(payload.error?.description || 'Unable to load domain information.');
  return payload.result;
}
