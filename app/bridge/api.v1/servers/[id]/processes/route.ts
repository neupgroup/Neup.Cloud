import { withServerApi } from '../api-route';
import { getProcesses } from '@/services/processes/processes-service';
export const GET = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'GET', (server, accountId) => getProcesses(server.id, accountId));
