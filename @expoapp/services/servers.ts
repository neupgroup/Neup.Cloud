const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export type Server = {
  id: string;
  name: string;
  type: string;
  provider: string;
  publicIp: string;
};

type ServerListResponse = { servers?: Server[]; error?: string };
type McpToolResponse = {
  jsonrpc?: string;
  error?: { code?: number; message?: string };
  result?: {
    structuredContent?: Server[];
    content?: Array<{ text?: string }>;
    isError?: boolean;
  };
};

// Fetch the authenticated account's servers from the existing Cloud MCP HTTP endpoint.
export async function getServers(): Promise<Server[]> {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to your Neup Cloud URL.');

  const response = await fetch(`${API_BASE_URL}/bridge/mcp.v1`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'mobile-servers-list',
      method: 'tools/call',
      params: { name: 'servers_list', arguments: {} },
    }),
  });
  const payload = await response.json() as McpToolResponse;
  if (!response.ok) throw new Error(payload.error?.message || 'Unable to load servers.');
  if (payload.result?.isError) throw new Error(payload.result.content?.[0]?.text || 'Unable to load servers.');
  const servers = payload.result?.structuredContent;
  return Array.isArray(servers) ? servers : [];
}
