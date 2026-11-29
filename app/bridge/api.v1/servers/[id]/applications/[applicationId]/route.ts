import { withServerApi } from '../../api-route';
import { executeCommand } from '@/services/server/commands/run/service';
import { getApplicationForServer, updateApplication } from '@/services/server/applications/service';
type Context = { params: Promise<{ id: string; applicationId: string }> };
async function invoke(request: Parameters<typeof withServerApi>[0], context: Context, method: 'GET' | 'POST' | 'PATCH') {
  const { id, applicationId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), method, async (server, accountId, body) => {
    if (method === 'GET') return getApplicationForServer(applicationId, server.id);
    const application = await getApplicationForServer(applicationId, server.id);
    if (!application) throw new Error('Application is not mapped to this server.');
    if (method === 'PATCH') {
      const { owner: _owner, id: _id, ...fields } = body;
      await updateApplication(applicationId, fields as never);
      return getApplicationForServer(applicationId, server.id);
    }
    if (typeof body.command !== 'string' || !body.command.trim()) throw new Error('command is required.');
    return executeCommand(server.id, body.command, String(body.description ?? application.name), body.command, `application:${applicationId}`, accountId);
  });
}
export const GET = (request: Parameters<typeof withServerApi>[0], context: Context) => invoke(request, context, 'GET');
export const POST = (request: Parameters<typeof withServerApi>[0], context: Context) => invoke(request, context, 'POST');
export const PATCH = (request: Parameters<typeof withServerApi>[0], context: Context) => invoke(request, context, 'PATCH');
