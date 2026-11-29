const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type Server = {
  id: string;
  name: string;
  type: string;
  provider: string;
  publicIp: string;
};

type ServerListResponse = { servers?: Server[]; error?: string };

export type ServerUsage = {
  memory: { totalBytes: number; usedBytes: number; percentage: number };
  storage: { totalBytes: number; usedBytes: number; percentage: number };
  network: { receivedBytes: number; sentBytes: number };
};

export type ServerStatus = {
  isTracking: boolean;
  ramHistory: { timestamp: number; used: number; total: number }[];
  networkHistory: { timestamp: number; incoming: number; outgoing: number }[];
};

type ServerUsageResponse = { result?: ServerUsage; error?: { description?: string } };
type ServerStatusResponse = { result?: ServerStatus; error?: { description?: string } };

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

// Fetch live RAM, root storage, and network counters for one server.
export async function getServerUsage(token: string, serverId: string): Promise<ServerUsage> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/usage`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as ServerUsageResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load server usage.');
  return payload.result;
}

// Fetch tracked metric history from the same status source used by the web dashboard.
export async function getServerStatus(token: string, serverId: string): Promise<ServerStatus> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/status`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as ServerStatusResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load server status.');
  return payload.result;
}
