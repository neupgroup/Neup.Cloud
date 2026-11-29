import { withServerApi } from '../../../api-route';
import { getCommandLog } from '@/services/logs/command-log';
export async function GET(request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string; logId: string }> }) {
  const { id, logId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'GET', async (server, accountId) => (await getCommandLog({ serverId: server.id, accountId, limit: 500 })).find((log) => log.id === logId) ?? null);
}
