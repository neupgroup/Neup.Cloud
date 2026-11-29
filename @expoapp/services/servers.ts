const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type Server = {
  id: string;
  name: string;
  type: string;
  provider: string;
  publicIp: string;
  moreDetails?: string | null;
};

export type ServerApplication = { id: string; name: string; language?: string; location?: string; appIcon?: string | null };
export type PackageUpdate = { name: string; currentVersion: string; newVersion: string; architecture: string; path: string };

type ServerListResponse = { servers?: Server[]; error?: string };

export type ServerUsage = {
  memory: { totalBytes: number; usedBytes: number; percentage: number };
  storage: { totalBytes: number; usedBytes: number; percentage: number };
  network: { receivedBytes: number; sentBytes: number };
};

export type ServerStatus = {
  isTracking: boolean;
  cpuHistory: { timestamp: number; usage: number }[];
  ramHistory: { timestamp: number; used: number; total: number }[];
  networkHistory: { timestamp: number; incoming: number; outgoing: number }[];
  temperatureHistory: { timestamp: number; celsius: number | null }[];
  temperatureSupported: boolean;
};

export type ServerUsageLogs = Pick<ServerStatus, 'cpuHistory' | 'ramHistory' | 'networkHistory' | 'temperatureHistory' | 'temperatureSupported'>;

export type ServerFile = { name: string; type: 'directory' | 'file' | 'symlink'; size: number; lastModified: string; permissions: string; linkTarget?: string };

type ServerUsageResponse = { result?: ServerUsage; error?: { description?: string } };
type ServerStatusResponse = { result?: ServerStatus; error?: { description?: string } };
type ServerUsageLogsResponse = { result?: ServerUsageLogs; error?: { description?: string } };
type ServerFilesResponse = { result?: { files: ServerFile[]; error?: string }; error?: { description?: string } };
type ServerApplicationsResponse = { result?: ServerApplication[]; error?: { description?: string } };
type PackageUpdatesResponse = { result?: PackageUpdate[]; error?: { description?: string } };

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

// Load only servers that are enabled and have not passed their expiration date.
export async function getActiveServers(token: string): Promise<Server[]> {
  const servers = await getServers(token);
  return servers.filter(isActiveServer);
}

// Interpret server lifecycle metadata using the same active-state rules as the web homepage.
function isActiveServer(server: Server) {
  let metadata: Record<string, unknown> = {};
  try {
    const parsed = server.moreDetails ? JSON.parse(server.moreDetails) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) metadata = parsed;
  } catch {
    metadata = {};
  }

  const disabled = metadata.disabled === true || (typeof metadata.disabled === 'string' && metadata.disabled.trim().toLowerCase() === 'true');
  const status = typeof metadata.status === 'string' ? metadata.status.trim().toLowerCase() : '';
  if (disabled || status === 'disabled' || status === 'expired') return false;

  const expiration = metadata.validTill ?? metadata.expiresAt;
  if (typeof expiration !== 'string' || !expiration.trim()) return true;
  const expirationTime = new Date(expiration).getTime();
  return !Number.isFinite(expirationTime) || expirationTime > Date.now();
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

// Fetch longer status history from the authenticated usage logs endpoint.
export async function getServerUsageLogs(token: string, serverId: string, durationMinutes = 60): Promise<ServerUsageLogs> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/usage/logs?durationMinutes=${durationMinutes}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as ServerUsageLogsResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load server status history.');
  return payload.result;
}

// List a directory on a server through the account-authorized file API.
export async function getServerFiles(token: string, serverId: string, path = '/', root = false): Promise<ServerFile[]> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const query = new URLSearchParams({ path, ...(root ? { root: 'true' } : {}) });
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/files?${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as ServerFilesResponse;
  console.log('[server file manager API] response', {
    status: response.status,
    ok: response.ok,
    payload,
  });
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to list this directory.');
  return payload.result.files ?? [];
}

// Fetch applications mapped to a server using its authenticated API route.
export async function getServerApplications(token: string, serverId: string): Promise<ServerApplication[]> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/applications`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as ServerApplicationsResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load server applications.');
  return payload.result;
}

// Fetch system package updates for one account-authorized server.
export async function getServerUpdates(token: string, serverId: string): Promise<PackageUpdate[]> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/updates`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as PackageUpdatesResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load server updates.');
  return payload.result;
}
