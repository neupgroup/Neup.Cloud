import { withServerApi } from '../../api-route';
import { searchFilesOnServer } from '@/services/server/server-file-service';
export const GET = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'GET', (server, accountId, _body, url) => searchFilesOnServer(server.id, url.searchParams.get('path') || '/', url.searchParams.get('query') || '', [], url.searchParams.get('root') === 'true', 200, accountId));
