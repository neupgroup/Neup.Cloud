

'use server';


import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { promisify } from 'node:util';
import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createServer as createServerRecord,
  deleteServer as deleteServerRecord,
  getServerByIdentifier,
  getServerById,
  getServers as getServersData,
  getServersWithRunningApplications as getServersWithRunningApplicationsData,
  toPublicServer,
  updateServer as updateServerRecord,
} from '@/services/server/data';
import {
  getRamUsage as getRamUsageLogic,
  getServerForRunner as getServerForRunnerLogic,
  getServerMemory as getServerMemoryLogic,
  getServerResourceUsage as getServerResourceUsageLogic,
  getSystemStats as getSystemStatsLogic,
  getSystemUptime as getSystemUptimeLogic,
} from '@/services/server/server-runtime';
import { runCommandOnServer } from '@/services/server/ssh';
import { getServerExpiration, parseServerMetadata } from '@/services/server/server-metadata';
import { getCurrentAccountId } from '@/services/account-profile';
import type { Server } from '@/services/server/types';

type ServerApplicationMap = {
  id: string;
  status: 'started' | 'stopped' | 'inactive';
  isPrimary: boolean;
  application: {
    id: string;
    name: string;
    appIcon?: string | null;
  };
};
const execFile = promisify(execFileCallback);

function isServerExpired(moreDetails?: string | null) {
  const validTill = getServerExpiration(moreDetails);
  if (!validTill) return false;

  const validTillDate = new Date(validTill);
  if (Number.isNaN(validTillDate.getTime())) return false;

  return validTillDate.getTime() <= Date.now();
}

export async function getSystemStats(serverId: string) {
  return getSystemStatsLogic(serverId);
}

// Return current RAM, root storage, and network counters for an account-authorized server.
export async function getServerResourceUsage(serverId: string, accountId?: string) {
  const resolvedAccountId = accountId ?? await getCurrentAccountId();
  if (!resolvedAccountId) return { error: 'Authentication required.' };
  const server = await getServerByIdentifier(serverId, resolvedAccountId);
  if (!server) return { error: 'Server not found or not accessible to this account.' };
  return getServerResourceUsageLogic(server.id);
}

export async function getRamUsage(serverId: string) {
  return getRamUsageLogic(serverId);
}

export async function getSystemUptime(serverId: string) {
  return getSystemUptimeLogic(serverId);
}

export async function getServerMemory(serverId: string) {
  return getServerMemoryLogic(serverId);
}

export async function createServer(serverData: {
  name: string;
  username: string;
  type: string;
  provider: string;
  moreDetails?: string;
  publicIp: string;
  privateIp: string;
  privateKey?: string | null;
  publicKey?: string | null;
}) {
  await createServerRecord(serverData);
  revalidatePath('/server/list');
}

export async function updateServer(
  id: string,
  serverData: Partial<{
    name: string;
    username: string;
    type: string;
    provider: string;
    moreDetails: string;
    publicIp: string;
    privateIp: string;
    privateKey: string | null;
    publicKey: string | null;
    proxyHandler: string;
    loadBalancer: string;
  }>
) {
  const filteredData = Object.fromEntries(
    Object.entries(serverData).filter(([key, value]) => {
      if ((key === 'privateIp' || key === 'privateKey') && (value === '' || value === undefined)) {
        return false;
      }

      return value !== undefined;
    })
  );

  if (typeof filteredData.moreDetails === 'string') {
    const accountId = await getCurrentAccountId();
    const existingServer = accountId ? await getServerById(id, accountId) : null;
    const incomingMetadata = parseServerMetadata(filteredData.moreDetails);
    const existingMetadata = parseServerMetadata(existingServer?.moreDetails);

    if (incomingMetadata.sshAuthMethod === 'password' && incomingMetadata.sshPassword === undefined) {
      incomingMetadata.sshPassword = existingMetadata.sshPassword;
    }

    if (incomingMetadata.sshAuthMethod === 'privateKey') {
      delete incomingMetadata.sshPassword;
    }

    filteredData.moreDetails = JSON.stringify(incomingMetadata);
  }

  if (Object.keys(filteredData).length === 0) {
    return;
  }

  await updateServerRecord(id, filteredData);
  revalidatePath(`/server/list/${id}`);
  revalidatePath('/server/list');
}

export async function deleteServer(id: string) {
  await deleteServerRecord(id);
  revalidatePath('/server/list');
}

export async function selectServer(serverId: string, serverName: string) {
  const accountId = await getCurrentAccountId();
  const server = accountId ? await getServerById(serverId, accountId) : null;
  if (!server) {
    throw new Error('Server not found.');
  }

  if (isServerExpired(server.moreDetails)) {
    throw new Error('This server is expired and cannot be selected.');
  }

  const { prisma } = await import('@neup/core/database/prisma');
  await prisma.account.update({
    where: { id: accountId as string },
    data: { selectedServer: serverId },
  });

  const cookieStore = await cookies();
  cookieStore.set('selected_server', serverId, {
    path: '/',
    sameSite: 'lax',
  });
  cookieStore.set('selected_server_name', serverName, {
    path: '/',
    sameSite: 'lax',
  });

  revalidatePath('/');
  revalidatePath('/server/list');
  return { success: true, serverId, serverName };
}

export async function getServers(accountIdOverride?: string): Promise<Server[]> {
  const accountId = accountIdOverride ?? await getCurrentAccountId();
  if (!accountId) return [];

  const servers = await getServersData(accountId);
  return servers.map((server: Parameters<typeof toPublicServer>[0]) => toPublicServer(server) as Server);
}

export async function getServersWithRunningApplications(): Promise<Array<Server & {
  applicationServerMaps?: ServerApplicationMap[];
}>> {
  const accountId = await getCurrentAccountId();
  if (!accountId) return [];

  const servers = await getServersWithRunningApplicationsData(accountId);
  return servers as Array<Server & {
    applicationServerMaps?: ServerApplicationMap[];
  }>;
}

export async function getServer(id: string): Promise<Server | null> {
  const accountId = await getCurrentAccountId();
  const server = accountId ? await getServerByIdentifier(id, accountId) : null;
  return server ? (toPublicServer(server) as Server) : null;
}

export async function getServerForRunner(id: string, accountIdOverride?: string) {
  const accountId = accountIdOverride ?? await getCurrentAccountId();
  return getServerForRunnerLogic(id, accountId);
}

export async function checkServerConnection(
  serverId: string,
  accountIdOverride?: string
): Promise<{
  success: boolean;
  message: string;
  checkedAt?: string;
}> {
  if (!serverId?.trim()) {
    throw new Error('Server ID is required.');
  }

  const accountId = accountIdOverride ?? await getCurrentAccountId();
  const server = accountId ? await getServerById(serverId, accountId) : null;

  if (!server) {
    throw new Error('Server not found.');
  }

  if (!server.username) {
    throw new Error('Server is missing username for SSH access.');
  }

  try {
    const result = await runCommandOnServer(
      server.publicIp,
      server.username,
      server.privateKey,
      'echo "Connection test successful"',
      undefined,
      undefined,
      true,
      {}
    );

    if (result.code !== 0) {
      return {
        success: false,
        message: result.stderr || 'Connection test failed.',
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      success: true,
      message: 'Connection is active and reachable.',
      checkedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection check failed.',
      checkedAt: new Date().toISOString(),
    };
  }
}

// Check SSH reachability for every server the account can access.
export async function checkServersConnectionStatuses(accountIdOverride?: string) {
  const accountId = accountIdOverride ?? await getCurrentAccountId();
  if (!accountId) return [];

  const servers = await getServersData(accountId);
  return Promise.all(servers.map(async (server) => {
    try {
      const status = await checkServerConnection(server.id, accountId);
      return { id: server.id, online: status.success, checkedAt: status.checkedAt ?? new Date().toISOString() };
    } catch {
      return { id: server.id, online: false, checkedAt: new Date().toISOString() };
    }
  }));
}

export async function generateSshKeyPair(input?: {
  name?: string;
  algorithm?: 'ed25519' | 'rsa' | 'ecdsa';
  passphrase?: string;
}) {
  const tempDir = await mkdtemp(join(tmpdir(), 'neup-ssh-keygen-'));
  const keyPath = join(tempDir, 'id_ed25519');
  const algorithm = input?.algorithm ?? 'ed25519';
  const passphrase = input?.passphrase ?? '';
  const comment = input?.name?.trim() || 'neup-cloud';
  const args = ['-t', algorithm, '-N', passphrase, '-C', comment, '-f', keyPath, '-q'];

  if (algorithm === 'rsa') {
    args.splice(2, 0, '-b', '4096');
  }

  if (algorithm === 'ecdsa') {
    args.splice(2, 0, '-b', '521');
  }

  try {
    await execFile('ssh-keygen', args);

    const [privateKey, publicKey] = await Promise.all([
      readFile(keyPath, 'utf8'),
      readFile(`${keyPath}.pub`, 'utf8'),
    ]);

    return {
      privateKey: privateKey.trim(),
      publicKey: publicKey.trim(),
    };
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `Failed to generate SSH key pair: ${error.message}`
        : 'Failed to generate SSH key pair.'
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
