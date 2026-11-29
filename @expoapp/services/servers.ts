const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type Server = {
  id: string;
  name: string;
  type: string;
  provider: string;
  publicIp: string;
};

type ServerListResponse = { servers?: Server[]; error?: string };

// Fetch the authenticated account's servers from the existing Cloud MCP HTTP endpoint.
export async function getServers(token: string): Promise<Server[]> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  if (!token) throw new Error('Your sign-in session is missing. Please sign in again.');

  const response = await fetch(`${API_BASE_URL}/bridge/mcp.v1/servers/list`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as ServerListResponse;
  if (!response.ok) throw new Error(payload.error || 'Unable to load servers.');
  return Array.isArray(payload.servers) ? payload.servers : [];
}
