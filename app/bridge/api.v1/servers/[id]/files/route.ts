import { withServerApi } from '../api-route';
import { browseDirectory } from '@/services/server/server-file-service';
export const GET = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'GET', (server, accountId, _body, url) => browseDirectory(server.id, url.searchParams.get('path') || '/', url.searchParams.get('root') === 'true', accountId));
