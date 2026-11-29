import { withServerApi } from '../api-route';
import { createApplication, getApplicationsForServer } from '@/services/server/applications/service';
export const GET = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'GET', (server) => getApplicationsForServer(server.id));
export const POST = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'POST', async (server, accountId, body) => {
  if (typeof body.name !== 'string' || typeof body.location !== 'string' || typeof body.language !== 'string') throw new Error('name, location, and language are required.');
  const applicationId = await createApplication({ ...body, owner: accountId } as never, server.id);
  return getApplicationsForServer(server.id).then((applications) => applications.find((item) => item.id === applicationId) ?? null);
});
