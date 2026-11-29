const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type Server = {
  id: string;
  name: string;
  type: string;
  provider: string;
  publicIp: string;
  moreDetails?: string | null;
};

export type ServerApplication = { id: string; name: string; language?: string; location?: string; repository?: string; appIcon?: string | null; information?: { supervisorServiceName?: string } };
export type ServerApplicationStatus = { processStatus: 'running' | 'stopped' | 'error' | 'not_running' | 'unknown'; availability: 'active' | 'inactive' | 'checking' | 'unknown'; uptime: string; metrics: { memory?: string; cpu?: string }; lastChecked: string; details?: string };
export type ServerApplicationLog = { kind: 'terminal' | 'error'; output: string };
export type NginxConfiguration = { id: string; name: string; isSynced?: boolean; serverName?: string; value?: { domainName?: string; serverIp?: string }; content?: string };
export type SslCertificate = { fileName: string; commonName: string; notBefore: string; notAfter: string; issuer: string; validUntil: string | null };
export type SslCertificateDetails = SslCertificate & { subject: string; fingerprint: string; serial: string; sans: string[]; fullText: string };
export type CertificateIssueResult = { success: boolean; message?: string; output?: string; actionRequired?: string; challenge?: string; dnsRecord?: string; sessionId?: string; error?: string };
export type PackageUpdate = { name: string; currentVersion: string; newVersion: string; architecture: string; path: string };
export type ServerPackageDetails = { raw: string; description: string; homepage: string | null };

type ServerListResponse = { result?: Server[]; error?: { description?: string } };
type LegacyServerListResponse = { servers?: Server[]; error?: string };
export type ServerConnectionStatus = { id: string; online: boolean; checkedAt: string };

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
export type ServerProcess = { pid: string; user: string; cpu: string; memory: string; name: string };
export type ServerProcessConnection = { protocol: string; localAddress: string; peerAddress: string; state: string; process: string; pid: string; port: string; command?: string; application?: { id: string; name: string } };
export type ServerProcessOverview = { processes: ServerProcess[]; connections: ServerProcessConnection[]; connectionError?: string };
export type SavedServerCommand = { id: string; name: string; command: string; description?: string };
export type ServerCommandLog = { id: string; command: string; commandName?: string; output?: string; status: string; runAt: string; source?: string | null };
export type LiveCommandInstance = { id: string; cwd?: string; status?: string; createdAt?: string };
export type LiveCommandResult = { output: string; cwd?: string };

type ServerUsageResponse = { result?: ServerUsage; error?: { description?: string } };
type ServerStatusResponse = { result?: ServerStatus; error?: { description?: string } };
type ServerUsageLogsResponse = { result?: ServerUsageLogs; error?: { description?: string } };
type ServerFilesResponse = { result?: { files: ServerFile[]; error?: string }; error?: { description?: string } };
type ServerApplicationsResponse = { result?: ServerApplication[]; error?: { description?: string } };
type ServerApplicationResponse<T> = { result?: T; error?: { description?: string } };
type PackageUpdatesResponse = { result?: PackageUpdate[]; error?: { description?: string } };
type ServerPackageDetailsResponse = { result?: ServerPackageDetails; error?: { description?: string } };
type ServerPackageUpdateResponse = { result?: { success: boolean; output?: string }; error?: { description?: string } };
type ServerCommandResponse<T> = { result?: T; error?: { description?: string } };
type ServerProcessResponse<T> = { result?: T; error?: { description?: string } };

// Load server processes and their listening port/application details.
export async function getServerProcesses(token: string, serverId: string, search = ''): Promise<ServerProcessOverview> {
  const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return requestServerProcessApi<ServerProcessOverview>(token, serverId, query);
}

// Load one process by its numeric operating-system PID.
export async function getServerProcess(token: string, serverId: string, processId: string): Promise<ServerProcess> {
  return requestServerProcessApi<ServerProcess>(token, serverId, `/${encodeURIComponent(processId)}`);
}

// Terminate one process on the selected server.
export async function killServerProcess(token: string, serverId: string, processId: string): Promise<{ success: boolean }> {
  return requestServerProcessApi<{ success: boolean }>(token, serverId, `/${encodeURIComponent(processId)}`, 'PATCH');
}

// Send an authenticated request to the process inventory and control API.
async function requestServerProcessApi<T>(token: string, serverId: string, endpoint: string, method = 'GET'): Promise<T> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/processes${endpoint}`, {
    method,
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await readJsonResponse<ServerProcessResponse<T>>(response);
  if (!response.ok || payload?.result === undefined || payload.result === null) {
    throw new Error(payload?.error?.description || `Unable to complete the process request (HTTP ${response.status}).`);
  }
  return payload.result;
}

// Send one authenticated request to a server command endpoint.
async function requestServerCommandApi<T>(token: string, serverId: string, endpoint: string, method = 'GET', body?: Record<string, unknown>): Promise<T> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/commands${endpoint}`, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-auth': token },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json() as ServerCommandResponse<T>;
  if (!response.ok || payload.result === undefined) throw new Error(payload.error?.description || 'Unable to complete the server command request.');
  return payload.result;
}

// Load the saved command shortcuts available in the web command manager.
export async function getSavedServerCommands(token: string, serverId: string) {
  return requestServerCommandApi<SavedServerCommand[]>(token, serverId, '');
}

// Execute a one-off command on the selected server.
export async function runServerCustomCommand(token: string, serverId: string, command: string) {
  return requestServerCommandApi<{ output: string }>(token, serverId, '/custom/run', 'POST', { command });
}

// Load recent command execution logs for the selected server.
export async function getServerCommandLogs(token: string, serverId: string, limit = 100) {
  return requestServerCommandApi<ServerCommandLog[]>(token, serverId, `/logs?limit=${limit}`);
}

// List live command sessions on the selected server.
export async function getLiveCommandInstances(token: string, serverId: string) {
  return requestServerCommandApi<LiveCommandInstance[]>(token, serverId, '/live/instances');
}

// Load one live command session's current state.
export async function getLiveCommandInstance(token: string, serverId: string, instanceId: string) {
  return requestServerCommandApi<LiveCommandInstance | null>(token, serverId, `/live/${encodeURIComponent(instanceId)}`);
}

// Create a live command session on the selected server.
export async function createLiveCommandInstance(token: string, serverId: string, instanceId: string) {
  return requestServerCommandApi<LiveCommandInstance>(token, serverId, `/live/${encodeURIComponent(instanceId)}`, 'POST', { status: 'active' });
}

// Execute one command in an existing live session.
export async function runLiveServerCommand(token: string, serverId: string, instanceId: string, command: string) {
  return requestServerCommandApi<LiveCommandResult>(token, serverId, `/live/${encodeURIComponent(instanceId)}`, 'POST', { command });
}

// Fetch the authenticated account's servers from the dedicated bridge API.
export async function getServers(token: string): Promise<Server[]> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  if (!token) throw new Error('Your sign-in session is missing. Please sign in again.');

  const headers = { Accept: 'application/json', 'x-auth': token };
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers`, { method: 'GET', headers });
  const payload = await readJsonResponse<ServerListResponse>(response);
  if (response.ok && Array.isArray(payload?.result)) return payload.result;
  if (response.status !== 401 && (!payload || response.status === 404 || !Array.isArray(payload.result))) {
    return getServersFromLegacyEndpoint(headers);
  }
  throw new Error(payload?.error?.description || `Unable to load servers (HTTP ${response.status}).`);
}

// Read the established MCP server list when the versioned list route is unavailable.
async function getServersFromLegacyEndpoint(headers: Record<string, string>): Promise<Server[]> {
  const response = await fetch(`${API_BASE_URL}/bridge/mcp.v1/servers/list`, { method: 'GET', headers });
  const payload = await readJsonResponse<LegacyServerListResponse>(response);
  if (!response.ok || !Array.isArray(payload?.servers)) {
    throw new Error(payload?.error || `Unable to load servers (HTTP ${response.status}).`);
  }
  return payload.servers;
}

// Parse JSON responses without throwing on HTML or empty error pages.
async function readJsonResponse<T>(response: Response): Promise<T | null> {
  try {
    return await response.json() as T;
  } catch {
    return null;
  }
}

// Load only servers that are enabled and have not passed their expiration date.
export async function getActiveServers(token: string): Promise<Server[]> {
  const servers = await getServers(token);
  return servers.filter(isActiveServer);
}

// Check whether one accessible server currently accepts its SSH credentials.
export async function getServerConnectionStatus(token: string, serverId: string): Promise<ServerConnectionStatus> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/connectivity`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as { result?: ServerConnectionStatus; error?: { description?: string } };
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to check server connectivity.');
  return payload.result;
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

// Fetch one application mapped to a server.
export async function getServerApplication(token: string, serverId: string, applicationId: string): Promise<ServerApplication> {
  return requestApplicationApi<ServerApplication>(token, serverId, `/${encodeURIComponent(applicationId)}`);
}

// Fetch the live process status and uptime of one mapped application.
export async function getServerApplicationStatus(token: string, serverId: string, applicationId: string): Promise<ServerApplicationStatus> {
  return requestApplicationApi<ServerApplicationStatus>(token, serverId, `/${encodeURIComponent(applicationId)}/status`);
}

// Start or stop one mapped application process.
export async function controlServerApplication(token: string, serverId: string, applicationId: string, action: 'start' | 'stop') {
  return requestApplicationApi<{ action: string; output: string }>(token, serverId, `/${encodeURIComponent(applicationId)}/status`, 'POST', { action });
}

// Fetch the latest stdout or stderr output for one application.
export async function getServerApplicationLog(token: string, serverId: string, applicationId: string, kind: 'terminal' | 'error'): Promise<ServerApplicationLog> {
  return requestApplicationApi<ServerApplicationLog>(token, serverId, `/${encodeURIComponent(applicationId)}/logs?kind=${kind}`);
}

// Clone the application's configured repository onto its server.
export async function cloneServerApplicationRepository(token: string, serverId: string, applicationId: string) {
  return requestApplicationApi<{ id?: string; status?: string; output?: string }>(token, serverId, `/${encodeURIComponent(applicationId)}/repository`, 'POST', {});
}

// Create and map an application on the selected server.
export async function createServerApplication(token: string, serverId: string, application: { name: string; location: string; language: string; repository?: string }) {
  return requestApplicationApi<ServerApplication>(token, serverId, '', 'POST', application);
}

// Load Nginx site configurations from one server.
export async function getNginxConfigurations(token: string, serverId: string) {
  return requestWebserviceApi<NginxConfiguration[]>(token, serverId, '/configurations/nginx');
}

// Load one Nginx site configuration's raw content.
export async function getNginxConfiguration(token: string, serverId: string, configId: string) {
  return requestWebserviceApi<NginxConfiguration>(token, serverId, `/configurations/nginx/${encodeURIComponent(configId)}`);
}

// Deploy a new Nginx site configuration.
export async function createNginxConfiguration(token: string, serverId: string, name: string, content: string) {
  return requestWebserviceApi<{ success: boolean; message?: string }>(token, serverId, '/configurations/nginx', 'POST', { name, content });
}

// Update and reload an existing Nginx site configuration.
export async function updateNginxConfiguration(token: string, serverId: string, configId: string, content: string) {
  return requestWebserviceApi<{ success: boolean; message?: string }>(token, serverId, `/configurations/nginx/${encodeURIComponent(configId)}`, 'PATCH', { content });
}

// Delete an Nginx site configuration.
export async function deleteNginxConfiguration(token: string, serverId: string, configId: string) {
  return requestWebserviceApi<{ success: boolean; message?: string }>(token, serverId, `/configurations/nginx/${encodeURIComponent(configId)}`, 'DELETE');
}

// Load installed SSL certificates from one server.
export async function getSslCertificates(token: string, serverId: string) {
  return requestWebserviceApi<SslCertificate[]>(token, serverId, '/certificates');
}

// Load details for one installed certificate.
export async function getSslCertificate(token: string, serverId: string, certificateId: string) {
  return requestWebserviceApi<SslCertificateDetails>(token, serverId, `/certificates/${encodeURIComponent(certificateId)}`);
}

// Issue a new certificate for one or more domains.
export async function issueSslCertificate(token: string, serverId: string, name: string, domains: string[], sessionId: string) {
  return requestWebserviceApi<CertificateIssueResult>(token, serverId, '/certificates', 'POST', { name, domains, sessionId });
}

// Complete DNS validation for a wildcard certificate request.
export async function verifySslCertificateChallenge(token: string, serverId: string, name: string, domains: string[], sessionId: string) {
  return requestWebserviceApi<CertificateIssueResult>(token, serverId, '/certificates', 'POST', { action: 'verify', name, domains, sessionId });
}

// Reissue a certificate and return any wildcard DNS challenge instructions.
export async function reissueSslCertificate(token: string, serverId: string, certificateId: string) {
  return requestWebserviceApi<CertificateIssueResult>(token, serverId, `/certificates/${encodeURIComponent(certificateId)}`, 'PATCH', { action: 'reissue' });
}

// Delete an installed certificate from a server.
export async function deleteSslCertificate(token: string, serverId: string, certificateId: string) {
  return requestWebserviceApi<{ success: boolean; output?: string }>(token, serverId, `/certificates/${encodeURIComponent(certificateId)}`, 'DELETE');
}

// Complete one authenticated request to the server webservices API.
async function requestWebserviceApi<T>(token: string, serverId: string, endpoint: string, method = 'GET', body?: Record<string, unknown>): Promise<T> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const url = `${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/webservices${endpoint}`;
  const response = await fetch(url, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-auth': token },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const responseText = await response.text();
  if (endpoint.includes('/certificates') || endpoint === '/certificates') {
    console.log(`[SSL certificates API] ${method} ${url}`, {
      status: response.status,
      ok: response.ok,
      headers: Object.fromEntries(response.headers.entries()),
      body: responseText,
    });
  }

  let payload: ServerApplicationResponse<T> | null = null;
  try {
    payload = JSON.parse(responseText) as ServerApplicationResponse<T>;
  } catch {
    payload = null;
  }
  if (!payload) {
    throw new Error(`Web services API returned a non-JSON response (HTTP ${response.status}) for ${new URL(url).pathname}. Check the API deployment and base URL.`);
  }
  if (!response.ok || payload.result === undefined || payload.result === null) throw new Error(payload.error?.description || 'Unable to complete the web services request.');
  return payload.result;
}

// Send one authenticated request to the server application API.
async function requestApplicationApi<T>(token: string, serverId: string, endpoint: string, method = 'GET', body?: Record<string, unknown>): Promise<T> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/applications${endpoint}`, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-auth': token },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json() as ServerApplicationResponse<T>;
  if (!response.ok || payload.result === undefined || payload.result === null) throw new Error(payload.error?.description || 'Unable to complete the application request.');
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

// Load package metadata from the authorized server package update API.
export async function getServerPackageDetails(token: string, serverId: string, packageName: string): Promise<ServerPackageDetails> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/servers/updates/${encodeURIComponent(packageName)}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as ServerPackageDetailsResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load package details.');
  return payload.result;
}

// Apply an available package upgrade to the authorized server.
export async function updateServerPackage(token: string, serverId: string, packageName: string) {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/servers/${encodeURIComponent(serverId)}/servers/updates/${encodeURIComponent(packageName)}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'x-auth': token, 'Content-Type': 'application/json' },
  });
  const payload = await response.json() as ServerPackageUpdateResponse;
  if (!response.ok || !payload.result?.success) throw new Error(payload.error?.description || 'Unable to update this package.');
  return payload.result;
}
