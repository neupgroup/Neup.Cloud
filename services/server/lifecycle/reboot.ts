import { executeQuickCommand } from '@/services/server/commands/run/service';

// Reboot a server and tolerate SSH closure during the restart.
export async function rebootServer(serverId: string) {
  if (!serverId) return { error: 'Server not selected' };
  const result = await executeQuickCommand(serverId, 'sudo reboot');
  if (result.error && !['closed', 'timeout', 'reset'].some((term) => result.error?.toLowerCase().includes(term))) {
    return { error: result.error };
  }
  return { success: true, message: 'Reboot initiated.' };
}
