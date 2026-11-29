
'use server';

import { getServerForRunner } from '@/services/server/server-service';
import { runCommandOnServer } from '@/services/server/ssh';
import { revalidatePath } from 'next/cache';
import { getServerUsageLogs } from '@/services/server/status/status-log';


const STATUS_DIR = "/.status";
const PID_FILE = `${STATUS_DIR}/status.pid`;
const CPU_LOG = `${STATUS_DIR}/cpu.usage`;
const RAM_LOG = `${STATUS_DIR}/ram.usage`;
const NET_LOG = `${STATUS_DIR}/network.usage`;
const TEMP_LOG = `${STATUS_DIR}/temperature.usage`;

const SCRIPT_CONTENT = `
SUDO=""
if command -v sudo >/dev/null 2>&1; then
    if sudo -n true >/dev/null 2>&1; then
        SUDO="sudo -n"
    fi
fi

if [ -z "$SUDO" ]; then
    echo "This action requires passwordless sudo on the server."
    exit 3
fi

$SUDO mkdir -p ${STATUS_DIR}
$SUDO chmod 755 ${STATUS_DIR} 2>/dev/null || true
echo $$ | $SUDO tee ${PID_FILE} > /dev/null

cleanup() {
    echo "Stopping status tracking..."
    $SUDO rm -f ${PID_FILE} 2>/dev/null || true
    exit 0
}
trap cleanup SIGINT SIGTERM

# Detect Interface
IFACE=$(ip route | grep default | awk '{print $5}' | head -n1)
if [ -z "$IFACE" ]; then IFACE=$(ls /sys/class/net | grep -v lo | head -n1); fi

get_net_bytes() {
    grep "$IFACE" /proc/net/dev | sed 's/:/ /' | awk '{print $2, $10}'
}

get_temp_c() {
    if command -v sensors > /dev/null 2>&1; then
        sensor_temp=$(sensors 2>/dev/null | awk 'match($0, /([+-]?[0-9]+([.][0-9]+)?)°C/, m) { gsub(/^\+/, "", m[1]); print m[1]; exit }')
        if [ -n "$sensor_temp" ]; then
            echo "$sensor_temp"
            return
        fi
    fi

    zone_temp=$(awk 'BEGIN { max = "" } { if ($1 ~ /^[0-9]+$/) { val = $1 / 1000; if (max == "" || val > max) max = val } } END { if (max != "") printf "%.1f\n", max }' /sys/class/thermal/thermal_zone*/temp 2>/dev/null)
    if [ -n "$zone_temp" ]; then
        echo "$zone_temp"
        return
    fi

    echo "nan"
}

# Initialize previous values
read PREV_RX PREV_TX <<< $(get_net_bytes)

echo "Starting status tracking in the background..."
while true; do
    ts=$(date +%s)

    # CPU usage: user, system, idle
    cpu_info=$(top -bn1 | grep "Cpu(s)" | sed "s/.*, *\\([0-9.]*\\)%* id.*/\\1/" | awk '{print 100 - $1}')
    echo "$ts $cpu_info" | $SUDO tee -a ${CPU_LOG} > /dev/null

    # RAM usage: total, used, free
    ram_info=$(free -m | grep Mem | awk '{print $2, $3, $4}')
    echo "$ts $ram_info" | $SUDO tee -a ${RAM_LOG} > /dev/null

    # Temperature usage: celsius
    temp_info=$(get_temp_c)
    echo "$ts $temp_info" | $SUDO tee -a ${TEMP_LOG} > /dev/null
    
    # Network usage: calc delta
    read CURR_RX CURR_TX <<< $(get_net_bytes)
    DIFF_RX=$((CURR_RX - PREV_RX))
    DIFF_TX=$((CURR_TX - PREV_TX))
    
    # Basic check for overflow/reset
    if [ $DIFF_RX -lt 0 ]; then DIFF_RX=0; fi
    if [ $DIFF_TX -lt 0 ]; then DIFF_TX=0; fi
    
    echo "$ts $DIFF_RX $DIFF_TX" | $SUDO tee -a ${NET_LOG} > /dev/null
    
    PREV_RX=$CURR_RX
    PREV_TX=$CURR_TX
    
    sleep 60
done
`;

export async function startStatusTracking(serverId: string) {
    const server = await getServerForRunner(serverId);
    if (!server || server.type !== 'Linux') {
        return { error: 'This feature is only for Linux servers.' };
    }
    if (!server.username) {
        return { error: 'Server SSH configuration is missing.' };
    }

    const command = `nohup bash -c '${SCRIPT_CONTENT.replace(/'/g, "'\\''")}' > /dev/null 2>&1 &`;

    try {
        await runCommandOnServer(server.publicIp, server.username, server.privateKey, command);
        revalidatePath('/server/status');
        return { success: true };
    } catch (e: any) {
        return { error: `Failed to start tracking: ${e.message}` };
    }
}

export async function stopStatusTracking(serverId: string) {
    const server = await getServerForRunner(serverId);
    if (!server) return { error: 'Server not found.' };
    if (!server.username) return { error: 'Server SSH configuration is missing.' };

    const command = `sudo systemctl stop neup-logger`;

    try {
        const result = await runCommandOnServer(server.publicIp, server.username, server.privateKey, command);
        revalidatePath('/server/status');
        if (result.code !== 0) {
            return { error: result.stderr || 'Failed to stop the service.' };
        }
        return { success: true };
    } catch (e: any) {
        return { error: `Failed to stop tracking: ${e.message}` };
    }
}


export type StatusData = {
    isTracking: boolean;
    cpuHistory: { timestamp: number; usage: number }[];
    ramHistory: { timestamp: number; used: number; total: number }[];
    temperatureSupported: boolean;
    temperatureHistory: { timestamp: number; celsius: number | null }[];
    networkHistory: { timestamp: number; incoming: number; outgoing: number }[];
};

export async function getStatus(
    serverId: string,
    endTime?: number,
    durationMinutes: number = 60,
    accountId?: string
): Promise<{ data?: StatusData; error?: string }> {
    const server = await getServerForRunner(serverId, accountId);
    if (!server) return { error: 'Server not found.' };
    if (!server.username) return { error: 'Server SSH configuration is missing.' };

    try {
        const historicalEndTime = endTime ?? Date.now();
        const [trackingResult, usageResult] = await Promise.all([
            runCommandOnServer(server.publicIp, server.username, server.privateKey, 'if pgrep -f neup-logger > /dev/null; then echo "active"; else echo "inactive"; fi'),
            getServerUsageLogs(serverId, {
                metrics: ['cpu', 'ram', 'network', 'temperature'],
                endTime: historicalEndTime,
                durationMinutes,
            }, accountId),
        ]);
        if (usageResult.error || !usageResult.data) return { error: usageResult.error || 'Failed to read status logs.' };

        return {
            data: {
                isTracking: trackingResult.stdout.trim() === 'active',
                cpuHistory: usageResult.data.cpuHistory ?? [],
                ramHistory: usageResult.data.ramHistory ?? [],
                networkHistory: usageResult.data.networkHistory ?? [],
                temperatureHistory: usageResult.data.temperatureHistory ?? [],
                temperatureSupported: usageResult.data.temperatureSupported ?? false,
            },
        };
    } catch (error) {
        return { error: `Failed to get status: ${error instanceof Error ? error.message : 'Unknown error.'}` };
    }
}

export async function getServerUptime(serverId: string) {
    const server = await getServerForRunner(serverId);
    if (!server) return { error: 'Server not found.' };
    if (!server.username) return { error: 'Server SSH configuration is missing.' };

    try {
        const result = await runCommandOnServer(server.publicIp, server.username, server.privateKey, 'uptime -p', undefined, undefined, true);
        if (result.code !== 0) {
            return { error: result.stderr || 'Failed to get uptime' };
        }
        return { uptime: result.stdout.replace('up ', '').trim() };
    } catch (e: any) {
        return { error: e.message };
    }
}
