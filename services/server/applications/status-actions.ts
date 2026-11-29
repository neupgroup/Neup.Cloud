'use server';

import { getApplication } from './_data';
import { findBestSupervisorProcessForApplication } from './_utils';
import { upsertApplicationServerStatus } from './server-map';
import { executeQuickCommand } from '@/services/saved-commands/saved-commands-service';
import { getServerByIdentifier } from '@/services/server/data';
import { getCurrentAccountId } from '@/services/account-profile';
import { getApplications } from './_data';
import { getApplicationForServer } from './crud';
import { getProcessDetails } from './process-management';
import { getSupervisorProcesses } from './processes';

export type ApplicationStatusSummary = {
  applicationId: string;
  name: string;
  status: 'running' | 'stopped' | 'crashed' | 'not_running' | 'unknown';
  processName?: string;
  processState?: string;
  uptime?: string | null;
};

// List account applications with their live Supervisor status on an authorized server.
export async function getApplicationsWithServerStatus(serverIdentifier: string, accountIdOverride?: string): Promise<ApplicationStatusSummary[]> {
  const accountId = accountIdOverride ?? await getCurrentAccountId();
  if (!accountId) throw new Error('Authentication required.');

  const server = await getServerByIdentifier(serverIdentifier, accountId);
  if (!server) throw new Error('Server not found or not accessible to this account.');

  const [applications, processes] = await Promise.all([
    getApplications(),
    getSupervisorProcesses(server.id),
  ]);

  return applications.map((application) => {
    const process = findBestSupervisorProcessForApplication(
      application.id,
      processes,
      application.information?.supervisorServiceName
    );
    const state = process?.state?.toUpperCase();
    const status: ApplicationStatusSummary['status'] = !process
      ? 'not_running'
      : state === 'RUNNING'
        ? 'running'
        : ['FATAL', 'BACKOFF', 'ERRORED'].includes(state ?? '')
          ? 'crashed'
          : ['STOPPED', 'EXITED'].includes(state ?? '')
            ? 'stopped'
            : ['STARTING'].includes(state ?? '')
              ? 'unknown'
              : 'unknown';

    return {
      applicationId: application.id,
      name: application.name,
      status,
      ...(process ? { processName: process.name, processState: process.state, uptime: process.uptime } : {}),
    };
  });
}

export type AppStatusResult = {
  processStatus: 'running' | 'stopped' | 'error' | 'not_running' | 'unknown';
  availability: 'active' | 'inactive' | 'checking' | 'unknown';
  uptime: string;
  metrics: {
    memory?: string;
    cpu?: string;
  };
  lastChecked: string;
  details?: string;
};

function mapSupervisorStateToProcessStatus(state?: string): AppStatusResult['processStatus'] {
  const normalizedState = (state || '').toUpperCase();

  if (normalizedState === 'RUNNING') return 'running';
  if (normalizedState === 'FATAL' || normalizedState === 'BACKOFF' || normalizedState === 'ERRORED') return 'error';
  if (normalizedState === 'STOPPED' || normalizedState === 'EXITED' || normalizedState === 'STARTING') return 'stopped';
  return 'unknown';
}

export async function checkApplicationStatus(applicationId: string, selectedServerId?: string | null): Promise<AppStatusResult> {
  const app = await getApplication(applicationId);
  const now = new Date().toISOString();

  if (!app) {
    return { processStatus: 'unknown', availability: 'unknown', uptime: 'N/A', metrics: {}, lastChecked: now };
  }

  const serverId = selectedServerId?.trim() || null;

  if (!serverId) {
    return { processStatus: 'unknown', availability: 'unknown', uptime: 'N/A', metrics: {}, lastChecked: now, details: 'No server selected' };
  }

  let processStatus: AppStatusResult['processStatus'] = 'not_running';
  let uptime = 'N/A';
  let memory = undefined;
  let cpu = undefined;

  try {
    const allProcesses = await getSupervisorProcesses(serverId);
    const matchedProcess = Array.isArray(allProcesses)
      ? findBestSupervisorProcessForApplication(app.id, allProcesses, app.information?.supervisorServiceName)
      : null;

    if (matchedProcess) {
      processStatus = mapSupervisorStateToProcessStatus(matchedProcess.state);
      uptime = matchedProcess.uptime || (processStatus === 'running' ? 'Running' : '0m');

      if (matchedProcess.pid) {
        const psResult = await executeQuickCommand(serverId, `ps -p ${matchedProcess.pid} -o %cpu=,rss=`);

        if (!psResult.error && psResult.output) {
          const [cpuValue, rssValue] = psResult.output.trim().split(/\s+/);
          if (cpuValue) {
            cpu = `${cpuValue}%`;
          }
          if (rssValue) {
            memory = `${(Number(rssValue) / 1024).toFixed(1)} MB`;
          }
        }
      }
    }
  } catch (error) {
    console.warn('Failed to check supervisor status:', error);
    processStatus = 'unknown';
  }

  let availability: AppStatusResult['availability'] = 'unknown';

  if (processStatus === 'running' || processStatus === 'unknown') {
    const uniquePorts = app.networkAccess?.map(Number).filter((p: number) => !isNaN(p) && p > 0) || [];

    if (uniquePorts.length > 0) {
      const port = uniquePorts[0];
      const curlCmd = `curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://localhost:${port}`;
      const curlResult = await executeQuickCommand(serverId, curlCmd);

      if (curlResult.exitCode === 0) {
        const httpCode = parseInt((curlResult.output || '').trim(), 10);
        availability = !isNaN(httpCode) && httpCode >= 200 && httpCode < 400 ? 'active' : 'inactive';
      } else {
        availability = 'inactive';
      }
    }
  } else {
    availability = 'inactive';
  }

  if (processStatus === 'running') {
    await upsertApplicationServerStatus(applicationId, serverId, 'started');
  } else if (processStatus === 'stopped' || processStatus === 'error' || processStatus === 'not_running') {
    await upsertApplicationServerStatus(applicationId, serverId, 'stopped');
  } else {
    await upsertApplicationServerStatus(applicationId, serverId, 'inactive');
  }

  return {
    processStatus,
    availability,
    uptime,
    metrics: { memory, cpu },
    lastChecked: now,
  };
}

// Load live process status for an application mapped to the requested server.
export async function getMappedApplicationStatus(applicationId: string, serverId: string) {
  const application = await getApplicationForServer(applicationId, serverId);
  if (!application) throw new Error('Application is not mapped to this server.');
  return checkApplicationStatus(applicationId, serverId);
}

// Start or stop the Supervisor process associated with a mapped application.
export async function setMappedApplicationProcessState(applicationId: string, serverId: string, action: 'start' | 'stop') {
  const application = await getApplicationForServer(applicationId, serverId);
  if (!application) throw new Error('Application is not mapped to this server.');
  const processes = await getSupervisorProcesses(serverId);
  const process = findBestSupervisorProcessForApplication(applicationId, processes, application.information?.supervisorServiceName);
  const processName = process?.name ?? application.information?.supervisorServiceName;
  if (!processName || !/^[a-zA-Z0-9_.:-]+$/.test(processName)) throw new Error('No valid Supervisor process is configured for this application.');
  const result = await executeQuickCommand(serverId, `sudo supervisorctl ${action} '${processName}'`);
  if (result.error) throw new Error(result.error);
  return { action, output: result.output ?? '' };
}

// Read the application's Supervisor stdout or stderr log from its configured log file.
export async function getMappedApplicationLog(applicationId: string, serverId: string, kind: 'terminal' | 'error') {
  const application = await getApplicationForServer(applicationId, serverId);
  if (!application) throw new Error('Application is not mapped to this server.');
  const serviceName = application.information?.supervisorServiceName;
  if (!serviceName) throw new Error('No Supervisor process is configured for this application.');
  const process = await getProcessDetails('supervisor', serviceName, serverId) as { pm2_env?: { pm_out_log_path?: string; pm_err_log_path?: string } } | null;
  const logPath = kind === 'error' ? process?.pm2_env?.pm_err_log_path : process?.pm2_env?.pm_out_log_path;
  if (!logPath || logPath === 'N/A') return { kind, output: 'No log file is configured for this application.' };
  const escapedPath = logPath.replace(/'/g, "'\\''");
  const result = await executeQuickCommand(serverId, `tail -n 200 -- '${escapedPath}' 2>&1`);
  if (result.error) throw new Error(result.error);
  return { kind, output: result.output ?? '' };
}
