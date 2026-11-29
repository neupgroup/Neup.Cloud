'use server';

import { revalidatePath } from 'next/cache';
import {
  createSavedCommand as createSavedCommandRecord,
  deleteSavedCommand as deleteSavedCommandRecord,
  getSavedCommands as getSavedCommandsData,
  updateSavedCommand as updateSavedCommandRecord,
} from '@/services/saved-commands/data';

// List saved server commands.
export async function getSavedCommands() { return getSavedCommandsData(); }

// Create a saved command and refresh its management page.
export async function createSavedCommand(data: { name: string; command: string; description?: string; nextCommands?: string[]; variables?: any[] }) {
  const result = await createSavedCommandRecord(data);
  revalidatePath('/server/commands');
  return result;
}

// Update a saved command and refresh its management page.
export async function updateSavedCommand(id: string, data: { name: string; command: string; description?: string; nextCommands?: string[]; variables?: any[] }) {
  const result = await updateSavedCommandRecord(id, data);
  revalidatePath('/server/commands');
  return result;
}

// Delete a saved command and refresh its management page.
export async function deleteSavedCommand(id: string) {
  const result = await deleteSavedCommandRecord(id);
  revalidatePath('/server/commands');
  return result;
}
