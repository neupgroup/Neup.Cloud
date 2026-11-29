import { withServerApi } from '../../../api-route';
import { deployNginxConfig } from '@/services/webservices/nginx/service';
import { getNginxConfigurationsForServer } from '@/services/webservices/runtime';

// List Nginx site configurations available on the authorized server.
export async function GET(request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) {
  return withServerApi(request, context.params, 'GET', (server, accountId) => getNginxConfigurationsForServer(server.id, accountId));
}

// Deploy a new Nginx site configuration to the authorized server.
export async function POST(request: Parameters<typeof withServerApi>[0], context: { params: Promise<{ id: string }> }) {
  return withServerApi(request, context.params, 'POST', async (server, accountId, body) => {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const content = typeof body.content === 'string' ? body.content : '';
    if (!isSafeNginxName(name)) throw new Error('name must use letters, numbers, dots, underscores, or hyphens.');
    if (name === 'default') throw new Error('The default Nginx configuration cannot be replaced here.');
    if (!content.trim()) throw new Error('content is required.');
    return deployNginxConfig(server.id, content, name, accountId);
  });
}

// Validate a config filename before passing it to the existing Nginx service.
function isSafeNginxName(name: string) {
  return /^[a-zA-Z0-9._-]{1,128}$/.test(name) && name !== '.' && name !== '..';
}
