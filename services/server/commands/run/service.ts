import { revalidatePath } from 'next/cache';
import {
  executeCommand as executeCommandLogic,
  executeQuickCommand as executeSavedQuickCommand,
  executeSavedCommand as executeSavedCommandLogic,
} from '@/services/saved-commands/saved-commands-service';

// Run a command on a server and retain it in command history.
export async function executeCommand(serverId: string, command: string, commandName?: string, displayCommand?: string, source?: string | null, accountId?: string) {
  const result = await executeCommandLogic(serverId, command, commandName, displayCommand, source, accountId);
  if (serverId) revalidatePath(`/servers/${serverId}`);
  return result;
}

// Run a command without creating a command-history entry.
export async function executeQuickCommand(serverId: string, command: string, accountId?: string) {
  return executeSavedQuickCommand(serverId, command, accountId);
}

// Execute a saved command and its configured follow-up commands.
export async function executeSavedCommand(serverId: string, savedCommandId: string, variables: Record<string, string> = {}, accountId?: string) {
  const result = await executeSavedCommandLogic(serverId, savedCommandId, variables, `commands:${savedCommandId}`, accountId);
  if (serverId) revalidatePath(`/servers/${serverId}`);
  return result;
}
