'use server';

// Moved from /app/(main)/processes/actions.ts
import { getServerForRunner } from '@/services/server/server-service';
import { runCommandOnServer } from '@/services/server/ssh';
import { getNetworkConnections, type NetworkConnection } from '@/services/server/network';
import { getApplicationsForServer } from '@/services/server/applications/service';

import type { Process } from './types';

export type ProcessApplicationMatch = { id: string; name: string };
export type ProcessConnection = NetworkConnection & { application?: ProcessApplicationMatch; command?: string };
export type ProcessOverview = { processes: Process[]; connections: ProcessConnection[]; connectionError?: string };

function parsePsOutput(output: string): Process[] {
    if (!output) return [];
    const lines = output.trim().split('\n');
    const processes: Process[] = [];

    for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 5) continue;

        const [pid, user, cpu, memory] = parts;
        const name = parts.slice(4).join(' ');

        processes.push({
            pid,
            user,
            cpu: `${cpu}%`,
            memory,
            name
        });
    }

    return processes;
}

export async function getProcesses(serverId: string, accountId?: string): Promise<{ processes?: Process[], error?: string }> {
    const server = await getServerForRunner(serverId, accountId);
    if (!server) {
        return { error: 'Server not found.' };
    }
    if (!server.username) {
        return { error: 'No username or SSH authentication configured for this server.' };
    }

    try {
        const osCheck = await runCommandOnServer(
            server.publicIp,
            server.username,
            server.privateKey,
            'uname -s',
            undefined,
            undefined,
            true
        );

        if (osCheck.code !== 0) {
            return { error: `Failed to detect operating system. Exit code: ${osCheck.code}` };
        }

        const os = osCheck.stdout.trim();
        if (os !== 'Linux') {
            return { error: `Operating system '${os}' is not supported. Only Linux is supported.` };
        }

        const command = "ps -eo pid,user,%cpu,%mem,cmd --no-headers";
        const result = await runCommandOnServer(
            server.publicIp,
            server.username,
            server.privateKey,
            command,
            undefined,
            undefined,
            true
        );

        if (result.code !== 0) {
            return { error: result.stderr || `Failed to get process list. Exit code: ${result.code}` };
        }

        const processes = parsePsOutput(result.stdout);
        processes.sort((a, b) => parseFloat(b.cpu) - parseFloat(a.cpu));
        return { processes };
    } catch (e: any) {
        return { error: `Failed to get process list: ${e.message}` };
    }
}

// Load processes, network bindings, and mapped application names for one authorized server.
export async function getProcessOverview(serverId: string, accountId?: string, search = ''): Promise<ProcessOverview | { error: string }> {
    const [processResult, connectionResult, applications] = await Promise.all([
        getProcesses(serverId, accountId),
        getNetworkConnections(serverId, accountId),
        getApplicationsForServer(serverId),
    ]);
    if (processResult.error) return { error: processResult.error };

    const processes = processResult.processes ?? [];
    const connections = (connectionResult.connections ?? []).map((connection): ProcessConnection => {
        const process = processes.find((item) => item.pid === connection.pid);
        const application = findApplicationForPort(connection, process, applications);
        return { ...connection, ...(process ? { command: process.name } : {}), ...(application ? { application } : {}) };
    });
    const query = search.trim().toLowerCase();
    const filteredProcesses = query
        ? processes.filter((process) => matchesSearch(query, [process.pid, process.user, process.cpu, process.memory, process.name]))
        : processes;
    const filteredConnections = query
        ? connections.filter((connection) => matchesSearch(query, [
            connection.protocol, connection.localAddress, connection.peerAddress, connection.state,
            connection.process, connection.pid, connection.port, connection.command,
            connection.application?.name, connection.application?.id,
        ]))
        : connections;

    return {
        processes: filteredProcesses,
        connections: filteredConnections,
        ...(connectionResult.error ? { connectionError: connectionResult.error } : {}),
    };
}

// Match a network binding to a mapped application using process metadata or a unique configured port.
function findApplicationForPort(connection: NetworkConnection, process: Process | undefined, applications: Awaited<ReturnType<typeof getApplicationsForServer>>): ProcessApplicationMatch | undefined {
    const command = `${process?.name ?? ''} ${connection.process}`.toLowerCase();
    const commandMatches = applications.filter((application) => {
        const serviceName = application.information?.supervisorServiceName?.toLowerCase();
        const appName = application.name.toLowerCase();
        const location = application.location.split('/').filter(Boolean).at(-1)?.toLowerCase();
        return Boolean((serviceName && command.includes(serviceName)) || (location && command.includes(location)) || (appName && command.includes(appName)));
    });
    if (commandMatches.length === 1) return { id: commandMatches[0].id, name: commandMatches[0].name };

    const port = Number(connection.port);
    const portMatches = applications.filter((application) => application.information?.networkInfo?.preferredPort?.includes(port));
    if (portMatches.length === 1) return { id: portMatches[0].id, name: portMatches[0].name };
    return undefined;
}

// Check whether any available process or connection field matches the search term.
function matchesSearch(query: string, values: Array<string | number | undefined>) {
    return values.some((value) => value !== undefined && String(value).toLowerCase().includes(query));
}

export async function killProcess(serverId: string, pid: string, accountId?: string): Promise<{ success?: boolean, error?: string }> {
    if (!/^\d+$/.test(pid)) return { error: 'Process ID must be numeric.' };
    const server = await getServerForRunner(serverId, accountId);
    if (!server) {
        return { error: 'Server not found.' };
    }
    if (!server.username) {
        return { error: 'No username or SSH authentication configured for this server.' };
    }

    try {
        const command = `sudo kill -9 ${pid}`;
        const result = await runCommandOnServer(
            server.publicIp,
            server.username,
            server.privateKey,
            command
        );

        if (result.code !== 0) {
            return { error: result.stderr || `Failed to kill process ${pid}. Exit code: ${result.code}` };
        }

        return { success: true };
    } catch (e: any) {
        return { error: `Failed to kill process: ${e.message}` };
    }
}
