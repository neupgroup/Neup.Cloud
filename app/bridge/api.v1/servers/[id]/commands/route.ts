import { withServerApi } from '../api-route';
import { getSavedCommands } from '@/services/server/commands/saved/service';
export const GET = (request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) => withServerApi(request, context.params, 'GET', () => getSavedCommands());
