import { withServerApi } from '../../../api-route';
import { getPackageDetails, updatePackage } from '@/services/server/system-updates';

type Context = { params: Promise<{ id: string; 'package-code': string }> };

// Return metadata for a named package on the authorized server.
export const GET = (request: Parameters<typeof withServerApi>[0], context: Context) =>
  withServerApi(request, context.params, 'GET', async (server, accountId) => {
    const { 'package-code': packageCode } = await context.params;
    const result = await getPackageDetails(server.id, packageCode, accountId);
    if (result.error) return { error: result.error };
    return result.details;
  });

// Upgrade the named package on the authorized server.
export const POST = (request: Parameters<typeof withServerApi>[0], context: Context) =>
  withServerApi(request, context.params, 'POST', async (server, accountId) => {
    const { 'package-code': packageCode } = await context.params;
    return updatePackage(server.id, packageCode, accountId);
  });
