import { withServerApi } from '../../../api-route';
import { runCustomCommandOnServer } from '@/services/server/commands/run/custom';
export const POST = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'POST', (server, accountId, body) => runCustomCommandOnServer(server.id, String(body.command ?? ''), accountId));
