import { revalidatePath } from 'next/cache';
import { createServerLog } from '@/services/logs/server';
import { runCommandOnServer } from '@/services/server/ssh';
import { getServerForRunner } from '@/services/server/server-runtime';

// Execute an arbitrary command on a server and record the result.
export async function runCustomCommandOnServer(serverId: string, command: string, accountId?: string) {
  if (!serverId || !command) return { error: 'Server and command are required.' };

  const server = await getServerForRunner(serverId, accountId);
  if (!server) return { error: 'Server not found.' };
  if (!server.username) return { error: 'No username or SSH authentication configured for this server.' };

  let result;
  try {
    result = await runCommandOnServer(server.publicIp, server.username, server.privateKey, command, undefined, undefined, false, {});
  } catch (error) {
    const description = error instanceof Error ? error.message : String(error);
    await createServerLog({ serverId, accountId, command, output: description, status: 'Error', source: 'commands:custom' });
    revalidatePath(`/servers/${serverId}`);
    return { error: `Failed to execute command: ${description}` };
  }

  const output = result.code === 0 ? result.stdout : result.stderr;
  await createServerLog({
    serverId,
    accountId,
    command,
    output,
    status: result.code === 0 ? 'Success' : 'Error',
    source: 'commands:custom',
  });
  revalidatePath(`/servers/${serverId}`);
  return { output: output || `Command executed with status code ${result.code}.` };
}
