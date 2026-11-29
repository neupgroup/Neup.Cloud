import { withServerApi } from '../api-route';
import { getProcessOverview } from '@/services/processes/processes-service';

type Context = { params: Promise<{ id: string }> };

// Return a process inventory alongside listening ports and their best application match.
export const GET = (request: Parameters<typeof withServerApi>[0], context: Context) => withServerApi(request, context.params, 'GET', (server, accountId, _body, url) => getProcessOverview(server.id, accountId, url.searchParams.get('search') ?? ''));
