import { withServerApi } from '../../../api-route';
import { getMappedApplicationLog } from '@/services/server/applications/status-actions';

type Context = { params: Promise<{ id: string; applicationId: string }> };

// Read the latest stdout or stderr lines for one mapped application.
export async function GET(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, applicationId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'GET', (server, _accountId, _body, url) => {
    const kind = url.searchParams.get('kind');
    if (kind !== 'terminal' && kind !== 'error') throw new Error('kind must be terminal or error.');
    return getMappedApplicationLog(applicationId, server.id, kind);
  });
}
