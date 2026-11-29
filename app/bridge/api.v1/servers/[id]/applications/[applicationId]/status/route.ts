import { withServerApi } from '../../../api-route';
import { getMappedApplicationStatus, setMappedApplicationProcessState } from '@/services/server/applications/status-actions';

type Context = { params: Promise<{ id: string; applicationId: string }> };

// Read live status for one application on the authorized server.
export async function GET(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, applicationId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'GET', (server) => getMappedApplicationStatus(applicationId, server.id));
}

// Start or stop one mapped application process.
export async function POST(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, applicationId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'POST', (server, _accountId, body) => {
    if (body.action !== 'start' && body.action !== 'stop') throw new Error('action must be start or stop.');
    return setMappedApplicationProcessState(applicationId, server.id, body.action);
  });
}
