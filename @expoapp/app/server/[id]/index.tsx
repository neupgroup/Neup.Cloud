import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServers, getServerStatus, getServerUsage, getServerUsageLogs, type Server, type ServerStatus, type ServerUsage, type ServerUsageLogs } from '@/services/servers';

// Show the selected server and its available management areas.
export default function ServerDetailScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [server, setServer] = useState<Server | null>(null);
  const [usage, setUsage] = useState<ServerUsage | null>(null);
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [history, setHistory] = useState<ServerUsageLogs | null>(null);
  const [usageError, setUsageError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadServer = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      const [servers, resourceUsage, serverStatus, statusHistory] = await Promise.all([
        getServers(session.token),
        getServerUsage(session.token, serverId).catch((cause) => {
          setUsageError(cause instanceof Error ? cause.message : 'Usage data is unavailable.');
          return null;
        }),
        getServerStatus(session.token, serverId).catch((cause) => {
          setStatusError(cause instanceof Error ? cause.message : 'Server status is unavailable.');
          return null;
        }),
        getServerUsageLogs(session.token, serverId).catch((cause) => {
          setStatusError(cause instanceof Error ? cause.message : 'Status history is unavailable.');
          return null;
        }),
      ]);
      setServer(servers.find((item) => item.id === serverId) ?? null);
      setUsage(resourceUsage);
      setStatus(serverStatus);
      setHistory(statusHistory);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load this server.');
    } finally {
      setLoading(false);
    }
  }, [serverId, session.token]);

  // Refresh all server overview metrics from the pull gesture.
  const refreshServer = useCallback(async () => {
    setRefreshing(true);
    await loadServer();
    setRefreshing(false);
  }, [loadServer]);

  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  useEffect(() => {
    if (session.token) void loadServer();
  }, [session.token, loadServer]);

  if (session.loading || !session.authenticated || loading) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: server?.name ?? 'Server', headerShown: false }} />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
        <View style={styles.headerCopy}><Text style={styles.eyebrow}>SERVER OVERVIEW</Text><Text style={styles.title}>{server?.name ?? 'Server'}</Text></View>
        <View style={styles.status}><View style={[styles.statusDot, status?.isTracking ? styles.statusDotActive : styles.statusDotInactive]} /><Text style={styles.statusText}>{status?.isTracking ? 'TRACKING' : status ? 'IDLE' : 'UNKNOWN'}</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshServer} tintColor={colors.accent} />}>
        {error || !server ? <View style={styles.empty}><Text style={styles.emptyTitle}>{error ? 'Couldn’t load server' : 'Server not found'}</Text><Text style={styles.muted}>{error || 'This server may have been removed or is not available to your account.'}</Text><Pressable onPress={() => { setLoading(true); void loadServer(); }} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> : <>
          <View style={styles.summaryCard}>
            <View style={styles.summaryIcon}><Text style={styles.summaryGlyph}>S</Text></View>
            <Text style={styles.summaryLabel}>PUBLIC IP ADDRESS</Text>
            <Text style={styles.ip}>{server.publicIp || 'IP address unavailable'}</Text>
            <View style={styles.metaRow}><Text style={styles.metaLabel}>Provider</Text><Text style={styles.metaValue}>{server.provider || '—'}</Text></View>
            <View style={styles.metaRow}><Text style={styles.metaLabel}>Server type</Text><Text style={styles.metaValue}>{server.type || '—'}</Text></View>
          </View>
          <Text style={styles.sectionTitle}>Resource usage</Text>
          <Text style={styles.sectionDescription}>Current usage across this server.</Text>
          <StatusHistoryCard title="CPU · last hour" unit="%" values={(history?.cpuHistory ?? status?.cpuHistory ?? []).map((point) => ({ timestamp: point.timestamp, value: point.usage }))} error={statusError} />
          <StatusHistoryCard title="RAM · last hour" unit="%" values={(history?.ramHistory ?? status?.ramHistory ?? []).map((point) => ({ timestamp: point.timestamp, value: point.total ? point.used / point.total * 100 : 0 }))} error={statusError} />
          <UsageCard title="RAM" used={status?.ramHistory.at(-1)?.used} total={status?.ramHistory.at(-1)?.total} percentage={status?.ramHistory.at(-1) ? Math.round(status.ramHistory.at(-1)!.used / status.ramHistory.at(-1)!.total * 100) : undefined} />
          <UsageCard title="Storage" used={usage?.storage.usedBytes} total={usage?.storage.totalBytes} percentage={usage?.storage.percentage} />
          <StatusHistoryCard title="Network · last hour" unit="MB / min" values={(history?.networkHistory ?? status?.networkHistory ?? []).map((point) => ({ timestamp: point.timestamp, value: point.incoming + point.outgoing }))} error={statusError} />
          {history?.temperatureSupported ? <StatusHistoryCard title="Temperature · last hour" unit="°C" values={(history.temperatureHistory ?? []).flatMap((point) => point.celsius === null ? [] : [{ timestamp: point.timestamp, value: point.celsius }])} error={statusError} /> : null}
          <NetworkUsageCard status={status} error={usageError} />
          <Text style={styles.sectionTitle}>Manage your server</Text>
          <Text style={styles.sectionDescription}>Choose an area to continue.</Text>
          <ManagementLink title="Applications" description="Deploy and manage apps on this server." icon="▦" onPress={() => router.push(`/applications?server=${encodeURIComponent(server.id)}`)} />
          <ManagementLink title="File manager" description="Browse files and folders on this server." icon="▤" onPress={() => router.push(`/server/${encodeURIComponent(server.id)}/files`)} />
          <ManagementLink title="Server settings" description="View server configuration and details." icon="⚙" onPress={() => {}} />
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

// Format byte counts for compact usage labels.
function formatBytes(bytes?: number) {
  if (bytes === undefined || !Number.isFinite(bytes)) return '—';
  const units = ['B', 'KB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) { value /= 1024; unitIndex += 1; }
  return `${value.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

// Display capacity usage with a progress bar.
function UsageCard({ title, used, total, percentage }: { title: string; used?: number; total?: number; percentage?: number }) {
  const progress = Math.max(0, Math.min(100, percentage ?? 0));
  return <View style={styles.usageCard}><View style={styles.usageTop}><Text style={styles.usageTitle}>{title}</Text><Text style={styles.usagePercent}>{percentage === undefined ? '—' : `${percentage}%`}</Text></View><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress}%` }]} /></View><Text style={styles.usageDetail}>{used === undefined ? 'Usage unavailable' : `${formatBytes(used)} used of ${formatBytes(total)}`}</Text></View>;
}

// Render a compact sparkline chart for a timestamped status metric.
function StatusHistoryCard({ title, unit, values, error }: { title: string; unit: string; values: { timestamp: number; value: number }[]; error: string }) {
  const points = values.filter((point) => Number.isFinite(point.value));
  const maximum = Math.max(...points.map((point) => point.value), 1);
  return <View style={styles.chartCard}>
    <View style={styles.usageTop}><Text style={styles.usageTitle}>{title}</Text><Text style={styles.chartUnit}>{points.length ? `${points.at(-1)?.value.toFixed(1)} ${unit}` : ''}</Text></View>
    {points.length > 1 ? <View style={styles.chart}>
      {points.slice(-24).map((point, index, visiblePoints) => <View key={`${point.timestamp}-${index}`} style={styles.chartColumn}>
        <View style={[styles.chartBar, { height: `${Math.max(5, point.value / maximum * 100)}%` }]} />
      </View>)}
    </View> : <Text style={styles.usageDetail}>{error || (points.length ? 'Collecting more samples for the chart.' : 'No tracked history available. Start status tracking on the server to collect metrics.')}</Text>}
    {points.length > 1 ? <View style={styles.chartAxis}><Text style={styles.chartAxisText}>{new Date(points[Math.max(0, points.length - 24)].timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text><Text style={styles.chartAxisText}>Now</Text></View> : null}
  </View>;
}

// Display total network bytes received and sent.
function NetworkUsageCard({ status, error }: { status: ServerStatus | null; error: string }) {
  const receivedMb = status?.networkHistory.reduce((sum, point) => sum + point.incoming, 0);
  const sentMb = status?.networkHistory.reduce((sum, point) => sum + point.outgoing, 0);
  return <View style={styles.usageCard}><Text style={styles.usageTitle}>Network · last hour</Text>{status && status.networkHistory.length ? <View style={styles.networkStats}><NetworkStat label="Received" value={(receivedMb ?? 0) * 1024 * 1024} /><NetworkStat label="Sent" value={(sentMb ?? 0) * 1024 * 1024} /></View> : <Text style={styles.usageDetail}>{error || 'No tracked network data for the last hour.'}</Text>}</View>;
}

// Display one network transfer counter.
function NetworkStat({ label, value }: { label: string; value: number }) {
  return <View style={styles.networkStat}><Text style={styles.metaLabel}>{label}</Text><Text style={styles.networkValue}>{formatBytes(value)}</Text></View>;
}

// Render a tappable shortcut to a server management area.
function ManagementLink({ title, description, icon, onPress }: { title: string; description: string; icon: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.linkCard}><View style={styles.linkIcon}><Text style={styles.linkGlyph}>{icon}</Text></View><View style={styles.linkCopy}><Text style={styles.linkTitle}>{title}</Text><Text style={styles.linkDescription}>{description}</Text></View><Text style={styles.chevron}>›</Text></Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 20, fontWeight: '700', marginTop: 3 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusDotActive: { backgroundColor: colors.success },
  statusDotInactive: { backgroundColor: colors.muted },
  statusText: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  content: { padding: spacing.lg, paddingBottom: 36 },
  summaryCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 17, padding: 18, marginBottom: 28 },
  usageCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15, marginBottom: 10 },
  chartCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15, marginBottom: 10 },
  chart: { height: 94, flexDirection: 'row', alignItems: 'flex-end', gap: 3, marginTop: 15, paddingTop: 4 },
  chartColumn: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  chartBar: { minHeight: 3, borderRadius: 3, backgroundColor: colors.accent },
  chartUnit: { color: colors.accent, fontSize: 11, fontWeight: '600' },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },
  chartAxisText: { color: colors.muted, fontSize: 9 },
  usageTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  usageTitle: { color: colors.foreground, fontSize: 13, fontWeight: '600' },
  usagePercent: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden', marginTop: 12 },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
  usageDetail: { color: colors.muted, fontSize: 11, marginTop: 9 },
  networkStats: { flexDirection: 'row', gap: 12, marginTop: 12 },
  networkStat: { flex: 1, backgroundColor: colors.background, borderRadius: 10, padding: 11 },
  networkValue: { color: colors.foreground, fontSize: 13, fontWeight: '600', marginTop: 6 },
  summaryIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  summaryGlyph: { color: colors.accent, fontSize: 19, fontWeight: '700' },
  summaryLabel: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1.1 },
  ip: { color: colors.foreground, fontSize: 18, fontWeight: '600', marginTop: 6, marginBottom: 18 },
  metaRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 11, marginTop: 10, flexDirection: 'row', justifyContent: 'space-between' },
  metaLabel: { color: colors.muted, fontSize: 12 },
  metaValue: { color: colors.foreground, fontSize: 12, fontWeight: '500', textTransform: 'capitalize' },
  sectionTitle: { color: colors.foreground, fontSize: 17, fontWeight: '600' },
  sectionDescription: { color: colors.muted, fontSize: 12, marginTop: 5, marginBottom: 15 },
  linkCard: { minHeight: 76, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 10 },
  linkIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  linkGlyph: { color: colors.accent, fontSize: 21 },
  linkCopy: { flex: 1 },
  linkTitle: { color: colors.foreground, fontSize: 14, fontWeight: '600' },
  linkDescription: { color: colors.muted, fontSize: 11, marginTop: 4 },
  chevron: { color: colors.muted, fontSize: 24 },
  empty: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 20, alignItems: 'center', gap: 10 },
  emptyTitle: { color: colors.foreground, fontSize: 16, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  retry: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 9, backgroundColor: colors.iconSurface, marginTop: 5 },
  retryText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
