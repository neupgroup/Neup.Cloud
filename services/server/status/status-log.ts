import { getServerForRunner } from '@/services/server/server-service';
import { runCommandOnServer } from '@/services/server/ssh';

const STATUS_LOG_FILES = {
  cpu: '/.status/cpu.usage',
  ram: '/.status/ram.usage',
  network: '/.status/network.usage',
  temperature: '/.status/temperature.usage',
} as const;

export type ServerUsageMetric = keyof typeof STATUS_LOG_FILES;

export type ServerUsageLogOptions = {
  metrics: ServerUsageMetric[];
  endTime?: number;
  durationMinutes?: number;
};

export type ServerUsageLogs = {
  cpuHistory?: { timestamp: number; usage: number }[];
  ramHistory?: { timestamp: number; used: number; total: number }[];
  networkHistory?: { timestamp: number; incoming: number; outgoing: number }[];
  temperatureHistory?: { timestamp: number; celsius: number | null }[];
  temperatureSupported?: boolean;
};

const MAX_HISTORY_DURATION_MINUTES = 30 * 24 * 60;

// Read requested historical usage logs from the server's file manager log files.
export async function getServerUsageLogs(
  serverId: string,
  options: ServerUsageLogOptions,
  accountId?: string
): Promise<{ data?: ServerUsageLogs; error?: string }> {
  const server = await getServerForRunner(serverId, accountId);
  if (!server) return { error: 'Server not found.' };
  if (!server.username) return { error: 'Server SSH configuration is missing.' };

  const metrics = [...new Set(options.metrics)];
  if (metrics.length === 0 || metrics.some((metric) => !(metric in STATUS_LOG_FILES))) {
    return { error: 'Select at least one supported metric: cpu, ram, network, temperature.' };
  }

  const durationMinutes = options.durationMinutes ?? 60;
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > MAX_HISTORY_DURATION_MINUTES) {
    return { error: `durationMinutes must be an integer between 1 and ${MAX_HISTORY_DURATION_MINUTES}.` };
  }

  const endTime = options.endTime ?? Date.now();
  if (!Number.isFinite(endTime) || endTime > Date.now()) return { error: 'endTime cannot be in the future.' };

  const startTime = endTime - durationMinutes * 60 * 1000;
  const startSeconds = Math.floor(startTime / 1000);
  const endSeconds = Math.floor(endTime / 1000);
  const intervalSeconds = getAggregationIntervalSeconds(durationMinutes);

  const results = await Promise.all(metrics.map(async (metric) => {
    const command = buildReadCommand(metric, startSeconds, endSeconds, intervalSeconds);
    const result = await runCommandOnServer(server.publicIp, server.username, server.privateKey, command);
    if (result.code !== 0 && result.stderr.trim()) throw new Error(result.stderr.trim());
    return [metric, result.stdout] as const;
  })).catch((error) => ({ error: error instanceof Error ? error.message : 'Failed to read status logs.' }));

  if (!Array.isArray(results)) return { error: results.error };

  const outputByMetric = Object.fromEntries(results) as Partial<Record<ServerUsageMetric, string>>;
  const data: ServerUsageLogs = {};

  if (outputByMetric.cpu !== undefined) {
    data.cpuHistory = parseLogLines(outputByMetric.cpu, (timestamp, values) => ({ timestamp, usage: parseFloat(values[0]) }));
  }
  if (outputByMetric.ram !== undefined) {
    data.ramHistory = parseLogLines(outputByMetric.ram, (timestamp, values) => ({ timestamp, total: parseInt(values[0], 10), used: parseInt(values[1], 10) }));
  }
  if (outputByMetric.network !== undefined) {
    data.networkHistory = parseLogLines(outputByMetric.network, (timestamp, values) => ({
      timestamp,
      incoming: parseFloat((parseInt(values[0], 10) / (1024 * 1024)).toFixed(2)),
      outgoing: parseFloat((parseInt(values[1], 10) / (1024 * 1024)).toFixed(2)),
    }));
  }
  if (outputByMetric.temperature !== undefined) {
    data.temperatureHistory = parseLogLines(outputByMetric.temperature, (timestamp, values) => {
      const value = parseFloat(values[0]);
      return { timestamp, celsius: Number.isFinite(value) ? value : null };
    });
    data.temperatureSupported = data.temperatureHistory.some((point) => point.celsius !== null);
  }

  return { data };
}

// Choose a chart-friendly aggregation interval for longer history ranges.
function getAggregationIntervalSeconds(durationMinutes: number) {
  if (durationMinutes <= 60) return 0;
  if (durationMinutes <= 360) return 15 * 60;
  if (durationMinutes <= 1440) return 30 * 60;
  if (durationMinutes <= 10080) return 240 * 60;
  return 720 * 60;
}

// Build an awk reader that filters a metric log to the requested historical window.
function buildReadCommand(metric: ServerUsageMetric, startSeconds: number, endSeconds: number, intervalSeconds: number) {
  const file = STATUS_LOG_FILES[metric];
  const sudo = 'sudo -n';
  if (metric === 'cpu') {
    return intervalSeconds === 0
      ? `${sudo} awk -v start=${startSeconds} -v end=${endSeconds} '$1 >= start && $1 <= end' ${file} 2>/dev/null`
      : `${sudo} awk -v start=${startSeconds} -v end=${endSeconds} -v interval=${intervalSeconds} '$1 >= start && $1 <= end { bin=int($1/interval)*interval; sum[bin]+=$2; count[bin]++ } END { for (b in sum) print b, sum[b]/count[b] }' ${file} 2>/dev/null | sort -n`;
  }
  if (metric === 'ram') {
    return intervalSeconds === 0
      ? `${sudo} awk -v start=${startSeconds} -v end=${endSeconds} '$1 >= start && $1 <= end' ${file} 2>/dev/null`
      : `${sudo} awk -v start=${startSeconds} -v end=${endSeconds} -v interval=${intervalSeconds} '$1 >= start && $1 <= end { bin=int($1/interval)*interval; total[bin]+=$2; used[bin]+=$3; count[bin]++ } END { for (b in used) print b, int(total[b]/count[b]), int(used[b]/count[b]) }' ${file} 2>/dev/null | sort -n`;
  }
  if (metric === 'network') {
    return intervalSeconds === 0
      ? `${sudo} awk -v start=${startSeconds} -v end=${endSeconds} '$1 >= start && $1 <= end' ${file} 2>/dev/null`
      : `${sudo} awk -v start=${startSeconds} -v end=${endSeconds} -v interval=${intervalSeconds} '$1 >= start && $1 <= end { bin=int($1/interval)*interval; rx[bin]+=$2; tx[bin]+=$3; count[bin]++ } END { for (b in rx) print b, int(rx[b]/count[b]), int(tx[b]/count[b]) }' ${file} 2>/dev/null | sort -n`;
  }
  return intervalSeconds === 0
    ? `${sudo} awk -v start=${startSeconds} -v end=${endSeconds} '$1 >= start && $1 <= end { print $1, $2 }' ${file} 2>/dev/null | sort -n`
    : `${sudo} awk -v start=${startSeconds} -v end=${endSeconds} -v interval=${intervalSeconds} '$1 >= start && $1 <= end { bin=int($1/interval)*interval; if ($2 != "nan") { sum[bin]+=$2; count[bin]++ } } END { first=int(start/interval)*interval; for (b=first; b<=end; b+=interval) if (count[b]) printf "%s %.2f\\n", b, sum[b]/count[b]; else print b, "nan" }' ${file} 2>/dev/null | sort -n`;
}

// Parse whitespace-delimited timestamped log lines and ignore malformed records.
function parseLogLines<T>(output: string, parse: (timestamp: number, values: string[]) => T) {
  return output.trim().split('\n').filter(Boolean).flatMap((line) => {
    const [timestampText, ...values] = line.trim().split(/\s+/);
    const timestampSeconds = Number(timestampText);
    if (!Number.isFinite(timestampSeconds) || values.length === 0) return [];
    const point = parse(timestampSeconds * 1000, values);
    return Object.values(point as Record<string, unknown>).every((value) => typeof value !== 'number' || Number.isFinite(value)) ? [point] : [];
  });
}
