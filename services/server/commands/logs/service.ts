import { getCommandLog, type CommandLogFilter } from '@/services/logs/command-log';

// Read server command logs using the shared command-log query service.
export async function getServerLogs(serverId: string, accountId?: string) {
  return getCommandLog({ serverId, accountId } satisfies CommandLogFilter);
}
