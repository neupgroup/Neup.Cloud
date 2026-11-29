import { withServerApi } from '../../../api-route';
import { executeLiveCommand, saveLiveCommandInstance } from '@/services/server/commands/live/service';
import { getLiveSessionById } from '@/services/live-sessions/data';
type Context = { params: Promise<{ id: string; instanceId: string }> };
async function invoke(request: Parameters<typeof withServerApi>[0], context: Context, method: 'GET' | 'POST') {
  const { id, instanceId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), method, async (server, accountId, body) => {
    const instance = await getLiveSessionById(instanceId);
    if (instance && instance.serverId !== server.id) throw new Error('Live instance belongs to another server.');
    if (method === 'GET') return instance;
    if (typeof body.command === 'string') {
      if (!instance) await saveLiveCommandInstance(instanceId, server.id);
      return executeLiveCommand(instanceId, server.id, body.command, accountId);
    }
    return saveLiveCommandInstance(instanceId, server.id, typeof body.status === 'string' ? body.status : undefined);
  });
}
export const GET = (request: Parameters<typeof withServerApi>[0], context: Context) => invoke(request, context, 'GET');
export const POST = (request: Parameters<typeof withServerApi>[0], context: Context) => invoke(request, context, 'POST');
