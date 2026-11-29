import { withServerApi } from '../../../api-route';
import { getLiveCommandInstances } from '@/services/server/commands/live/service';
export const GET = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'GET', (server) => getLiveCommandInstances(server.id));
