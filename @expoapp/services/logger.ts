const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type LoggerProject = { id: string; name: string; createdOn: string };
export type LoggerProjectDetails = LoggerProject & {
  ingestKey: string;
  allowLocalhostErrors: boolean;
  allowWithoutOrigin: boolean;
  allowedErrorDomains: string[];
  errorsPerMinute: number;
  errorsPerTenMinutes: number;
};
export type LoggerActivity = {
  id: string;
  type: string | null;
  data: unknown;
  loggedOn: string;
  project: { id: string; name: string; createdOn: string };
};

type LoggerProjectsResponse = { result?: LoggerProject[]; error?: { description?: string } };
type LoggerProjectDetailsResponse = { result?: LoggerProjectDetails; error?: { description?: string } };
type LoggerProjectLogsResponse = { result?: { activities: LoggerActivity[]; currentPage: number; totalPages: number; total: number }; error?: { description?: string } };

// Load logger projects shown by the web logger.
export async function getLoggerProjects(token: string) {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/logger/projects`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as LoggerProjectsResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load logger projects.');
  return payload.result;
}

// Load project settings and ingest credentials for the signed-in account.
export async function getLoggerProjectDetails(token: string, projectId: string) {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/logger/projects/${encodeURIComponent(projectId)}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as LoggerProjectDetailsResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load logger project details.');
  return payload.result;
}

// Load recent activity for one logger project.
export async function getLoggerProjectLogs(token: string, projectId: string, pageSize = 25) {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');
  const query = new URLSearchParams({ page: '1', pageSize: String(pageSize) });
  const response = await fetch(`${API_BASE_URL}/bridge/api.v1/logger/projects/${encodeURIComponent(projectId)}/logs?${query}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'x-auth': token },
  });
  const payload = await response.json() as LoggerProjectLogsResponse;
  if (!response.ok || !payload.result) throw new Error(payload.error?.description || 'Unable to load logger project logs.');
  return payload.result;
}
