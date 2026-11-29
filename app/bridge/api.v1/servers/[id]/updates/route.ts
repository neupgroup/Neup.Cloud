import { withServerApi } from '../api-route';
import { getSystemUpdates, refreshPackageList } from '@/services/server/system-updates';

type Context = { params: Promise<{ id: string }> };

// Return available package updates for an account-authorized server.
export const GET = (request: Parameters<typeof withServerApi>[0], context: Context) =>
  withServerApi(request, context.params, 'GET', async (server, accountId) => {
    const result = await getSystemUpdates(server.id, accountId);
    if (result.error) return { error: result.error };
    return result.updates;
  });

// Refresh apt metadata and return the latest package update list.
export const POST = (request: Parameters<typeof withServerApi>[0], context: Context) =>
  withServerApi(request, context.params, 'POST', async (server, accountId) => {
    const refreshed = await refreshPackageList(server.id, accountId);
    if (refreshed.error) return { error: refreshed.error };
    const result = await getSystemUpdates(server.id, accountId);
    if (result.error) return { error: result.error };
    return result.updates;
  });
