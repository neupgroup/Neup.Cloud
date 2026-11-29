import { withServerApi } from '../../api-route';
import { getProcesses, killProcess } from '@/services/processes/processes-service';
type Context = { params: Promise<{ id: string; processId: string }> };
async function invoke(request: Parameters<typeof withServerApi>[0], context: Context, method: 'GET' | 'PATCH') {
  const { id, processId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), method, async (server, accountId, body) => {
    if (!/^\d+$/.test(processId)) return { error: 'Process ID must be numeric.' };
    if (method === 'PATCH') return killProcess(server.id, processId, accountId);
    const result = await getProcesses(server.id, accountId);
    if (result.error) return { error: result.error };
    return result.processes?.find((process) => process.pid === processId) ?? { error: 'Process not found.' };
  });
}
export const GET = (request: Parameters<typeof withServerApi>[0], context: Context) => invoke(request, context, 'GET');
export const PATCH = (request: Parameters<typeof withServerApi>[0], context: Context) => invoke(request, context, 'PATCH');
