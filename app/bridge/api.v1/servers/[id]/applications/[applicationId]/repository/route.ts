import { withServerApi } from '../../../api-route';
import { getApplicationForServer } from '@/services/server/applications/crud';
import { performGitOperation } from '@/services/server/applications/repository';

type Context = { params: Promise<{ id: string; applicationId: string }> };

// Clone the repository configured for one application on its authorized server.
export async function POST(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, applicationId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'POST', async (server) => {
    const application = await getApplicationForServer(applicationId, server.id);
    if (!application) throw new Error('Application is not mapped to this server.');
    if (!application.repository) throw new Error('This application has no repository configured.');
    return performGitOperation(applicationId, server.id, 'clone');
  });
}
