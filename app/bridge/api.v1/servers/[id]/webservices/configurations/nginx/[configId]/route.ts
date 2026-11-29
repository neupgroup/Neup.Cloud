import { withServerApi } from '../../../../api-route';
import { deleteNginxConfig, deployNginxConfig } from '@/services/webservices/nginx/service';
import { getNginxConfigurationContent } from '@/services/webservices/runtime';

type Context = { params: Promise<{ id: string; configId: string }> };

// Read raw configuration contents for one Nginx site.
export async function GET(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, configId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'GET', async (server, accountId) => {
    if (!isSafeNginxName(configId)) throw new Error('Invalid Nginx configuration name.');
    const content = await getNginxConfigurationContent(server.id, configId, accountId);
    if (content === null) throw new Error('Nginx configuration not found.');
    return { id: configId, name: configId, content };
  });
}

// Update and reload one Nginx site configuration.
export async function PATCH(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, configId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'PATCH', async (server, accountId, body) => {
    if (!isSafeNginxName(configId) || configId === 'default') throw new Error('Invalid or reserved Nginx configuration name.');
    if (typeof body.content !== 'string' || !body.content.trim()) throw new Error('content is required.');
    return deployNginxConfig(server.id, body.content, configId, accountId);
  });
}

// Remove one Nginx configuration from the authorized server.
export async function DELETE(request: Parameters<typeof withServerApi>[0], context: Context) {
  const { id, configId } = await context.params;
  return withServerApi(request, Promise.resolve({ id }), 'DELETE', (server, accountId) => {
    if (!isSafeNginxName(configId) || configId === 'default') throw new Error('Invalid or reserved Nginx configuration name.');
    return deleteNginxConfig(server.id, configId, accountId);
  });
}

// Validate a config filename before passing it to the existing Nginx service.
function isSafeNginxName(name: string) {
  return /^[a-zA-Z0-9._-]{1,128}$/.test(name) && name !== '.' && name !== '..';
}
