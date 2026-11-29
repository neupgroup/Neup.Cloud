import { withServerApi } from '../../api-route';
import { getSystemUpdates } from '@/services/server/system-updates';

type Context = { params: Promise<{ id: string }> };

// Return packages with available upgrades for an authorized server.
export const GET = (
  request: Parameters<typeof withServerApi>[0],
  context: Context
) => withServerApi(request, context.params, 'GET', async (server, accountId) => {
  const result = await getSystemUpdates(server.id, accountId);
  if (result.error) return { error: result.error };
  return { packages: result.updates };
});
