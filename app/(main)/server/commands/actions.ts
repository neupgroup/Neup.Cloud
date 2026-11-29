'use server';

import { revalidatePath } from 'next/cache';
import { executeSavedCommand } from '@/services/server/commands/run/service';
import { executeSavedCommand as executeSavedCommandLogic } from '@/services/saved-commands/saved-commands-service';
import { runCustomCommandOnServer } from '@/services/server/commands/run/custom';

// Run a saved command through the server-only command service.
export async function executeSavedCommandAction(serverId: string, commandId: string, variables: Record<string, string>) {
  const result = await executeSavedCommand(serverId, commandId, variables);
  if (serverId) revalidatePath(`/servers/${serverId}`);
  return result;
}

// Run a saved command from the command detail screen.
export async function executeSavedCommandDetailAction(serverId: string, commandId: string, variables: Record<string, string>) {
  const result = await executeSavedCommandLogic(serverId, commandId, variables, `commands:${commandId}`);
  if (serverId) revalidatePath(`/servers/${serverId}`);
  return result;
}

// Run a custom command through the server-only command service.
export async function runCustomCommandAction(serverId: string, command: string) {
  const result = await runCustomCommandOnServer(serverId, command);
  if (serverId) revalidatePath(`/servers/${serverId}`);
  return result;
}
