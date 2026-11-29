import { runCommandOnServer } from '@/services/server/ssh';
import { createServerLog } from '@/services/logs/server';
import { getServerByIdentifier } from '@/services/server/data';
import { getCurrentAccountId } from '@/services/account-profile';

export async function getServerForRunner(id: string, accountId?: string | null) {
  const resolvedAccountId = accountId ?? await getCurrentAccountId();
  if (!resolvedAccountId) return null;

  return getServerByIdentifier(id, resolvedAccountId);
}

export async function getRamUsage(serverId: string) {
  const server = await getServerForRunner(serverId);
  if (!server) {
    return { error: 'Server not found.' };
  }
  if (!server.username) {
    return { error: 'Server is missing username or SSH authentication configuration for SSH access.' };
  }

  try {
    const result = await runCommandOnServer(server.publicIp, server.username, server.privateKey, 'ps -eo rss=', undefined, undefined, false, {});
    if (result.code !== 0) {
      return { error: result.stderr || 'Failed to get RAM usage.' };
    }

    const totalRamKb = result.stdout
      .trim()
      .split('\n')
      .reduce((sum, line) => {
        const value = parseInt(line.trim(), 10);
        return sum + (isNaN(value) ? 0 : value);
      }, 0);

    return { usedRam: Math.round(totalRamKb / 1024) };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function getSystemStats(serverId: string) {
  const server = await getServerForRunner(serverId);
  if (!server) {
    return { error: 'Server not found.' };
  }
  if (!server.username) {
    return { error: 'Server is missing username or SSH authentication configuration for SSH access.' };
  }

  try {
    const command = `
    vmstat 1 2 | tail -1 | awk '{print 100 - $15}'
    echo "---"
    free -m | awk 'NR==2{print $2 " " $3}'
    `;

    const result = await runCommandOnServer(server.publicIp, server.username, server.privateKey, command, undefined, undefined, false, {});
    if (result.code !== 0) {
      return { error: result.stderr || 'Failed to get system stats.' };
    }

    const [cpuLine, ramLine] = result.stdout.trim().split('---');
    const cpuUsage = parseFloat(cpuLine.trim());
    const [totalRam, usedRam] = ramLine.trim().split(' ').map(Number);

    return {
      cpuUsage: isNaN(cpuUsage) ? 0 : cpuUsage,
      memory: {
        total: totalRam,
        used: usedRam,
        percentage: totalRam > 0 ? Math.round((usedRam / totalRam) * 100) : 0,
      },
    };
  } catch (error: any) {
    return { error: error.message };
  }
}

// Read current memory, root filesystem, and network byte counters from the server.
export async function getServerResourceUsage(serverId: string) {
  const server = await getServerForRunner(serverId);
  if (!server) return { error: 'Server not found.' };
  if (!server.username) return { error: 'Server is missing username or SSH authentication configuration for SSH access.' };

  try {
    const command = `free -b | awk 'NR==2 {print $2, $3}'\ndf -B1 / | awk 'NR==2 {print $2, $3}'\nawk 'NR>2 {rx += $2; tx += $10} END {print rx+0, tx+0}' /proc/net/dev`;
    const result = await runCommandOnServer(server.publicIp, server.username, server.privateKey, command, undefined, undefined, false, {});
    if (result.code !== 0) return { error: result.stderr || 'Failed to get server resource usage.' };

    const [memoryLine, storageLine, networkLine] = result.stdout.trim().split('\n');
    const [memoryTotal, memoryUsed] = memoryLine.split(/\s+/).map(Number);
    const [storageTotal, storageUsed] = storageLine.split(/\s+/).map(Number);
    const [networkReceived, networkSent] = networkLine.split(/\s+/).map(Number);
    if (![memoryTotal, memoryUsed, storageTotal, storageUsed, networkReceived, networkSent].every(Number.isFinite)) {
      return { error: 'Could not parse server resource usage.' };
    }

    return {
      memory: { totalBytes: memoryTotal, usedBytes: memoryUsed, percentage: memoryTotal ? Math.round(memoryUsed / memoryTotal * 100) : 0 },
      storage: { totalBytes: storageTotal, usedBytes: storageUsed, percentage: storageTotal ? Math.round(storageUsed / storageTotal * 100) : 0 },
      network: { receivedBytes: networkReceived, sentBytes: networkSent },
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Failed to get server resource usage.' };
  }
}

export async function getSystemUptime(serverId: string) {
  const server = await getServerForRunner(serverId);
  if (!server) {
    return { error: 'Server not found.' };
  }
  if (!server.username) {
    return { error: 'Server is missing username or SSH authentication configuration for SSH access.' };
  }

  try {
    const result = await runCommandOnServer(server.publicIp, server.username, server.privateKey, 'cat /proc/uptime', undefined, undefined, false, {});
    if (result.code !== 0) {
      return { error: result.stderr || 'Failed to get uptime.' };
    }

    const seconds = parseFloat(result.stdout.trim().split(/\s+/)[0]);
    if (isNaN(seconds)) {
      return { error: 'Could not parse uptime data.' };
    }

    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor((seconds % (3600 * 24)) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const parts = [];

    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (m > 0 || parts.length === 0) parts.push(`${m}m`);

    return { uptime: parts.join(' ') };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function getServerMemory(serverId: string) {
  const server = await getServerForRunner(serverId);
  if (!server) {
    return { error: 'Server not found.' };
  }
  if (!server.username) {
    return { error: 'Server is missing username or SSH authentication configuration for SSH access.' };
  }

  try {
    const result = await runCommandOnServer(
      server.publicIp,
      server.username,
      server.privateKey,
      "grep -E 'MemTotal|MemAvailable' /proc/meminfo",
      undefined,
      undefined,
      false, {}
    );

    if (result.code !== 0) {
      return { error: `Failed to fetch memory info: ${result.stderr}` };
    }

    const totalMatch = result.stdout.match(/MemTotal:\s+(\d+)\s+kB/);
    const availableMatch = result.stdout.match(/MemAvailable:\s+(\d+)\s+kB/);

    if (!totalMatch) {
      return { error: 'Could not parse MemTotal' };
    }

    const totalKb = parseInt(totalMatch[1], 10);
    const availableKb = availableMatch ? parseInt(availableMatch[1], 10) : 0;

    return {
      totalKb,
      availableKb,
      ram: {
        total: totalKb,
        available: availableKb,
      },
    };
  } catch (error: any) {
    return { error: error.message };
  }
}

export async function runCustomCommandOnServer(serverId: string, command: string) {
  if (!serverId || !command) {
    return { error: 'Server and command are required.' };
  }

  const server = await getServerForRunner(serverId);
  if (!server) {
    return { error: 'Server not found.' };
  }
  if (!server.username) {
    return { error: 'No username or SSH authentication configured for this server.' };
  }

  try {
    const result = await runCommandOnServer(
      server.publicIp,
      server.username,
      server.privateKey,
      command
      ,
      undefined,
      undefined,
      false, {}
    );

    const output = result.code === 0 ? result.stdout : result.stderr;
    const status = result.code === 0 ? 'Success' : 'Error';

    await createServerLog({
      serverId,
      command,
      output,
      status,
      source: 'commands:custom',
    });

    return { output: output || `Command executed with status code ${result.code}.` };
  } catch (error: any) {
    await createServerLog({
      serverId,
      command,
      output: error.message,
      status: 'Error',
      source: 'commands:custom',
    });

    return { error: `Failed to execute command: ${error.message}` };
  }
}
