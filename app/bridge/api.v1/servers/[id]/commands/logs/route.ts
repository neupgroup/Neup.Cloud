import { withServerApi } from '../../api-route';
import { getCommandLog } from '@/services/logs/command-log';
export const GET = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'GET', (server, accountId, _body, url) => getCommandLog({ serverId: server.id, accountId, limit: Number(url.searchParams.get('limit')) || 100, offset: Number(url.searchParams.get('offset')) || 0 }));
