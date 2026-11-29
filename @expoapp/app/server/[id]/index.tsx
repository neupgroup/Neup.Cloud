import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServers, getServerStatus, getServerUsage, type Server, type ServerStatus, type ServerUsage } from '@/services/servers';

// Show current server metrics and links to its management areas.
export default function ServerDetailScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [server, setServer] = useState<Server | null>(null);
  const [usage, setUsage] = useState<ServerUsage | null>(null);
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [serverLoading, setServerLoading] = useState(true);
  const [usageLoading, setUsageLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(true);
  const [serverError, setServerError] = useState('');
  const [usageError, setUsageError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadServer = useCallback(async () => {
    if (!session.token || !serverId) return;
    setServer(null);
    setUsage(null);
    setStatus(null);
    setServerError('');
    setUsageError('');
    setStatusError('');
    setServerLoading(true);
    setUsageLoading(true);
    setStatusLoading(true);

    const serverRequest = getServers(session.token)
      .then((servers) => setServer(servers.find((item) => item.id === serverId) ?? null))
      .catch((cause) => setServerError(cause instanceof Error ? cause.message : 'Unable to load this server.'))
      .finally(() => setServerLoading(false));
    const usageRequest = getServerUsage(session.token, serverId)
      .then(setUsage)
      .catch((cause) => setUsageError(cause instanceof Error ? cause.message : 'RAM usage is unavailable.'))
      .finally(() => setUsageLoading(false));
    const statusRequest = getServerStatus(session.token, serverId)
      .then(setStatus)
      .catch((cause) => setStatusError(cause instanceof Error ? cause.message : 'Current status is unavailable.'))
      .finally(() => setStatusLoading(false));

    await Promise.all([serverRequest, usageRequest, statusRequest]);
  }, [serverId, session.token]);

  // Refresh server information and current metrics from the pull gesture.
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

  const openUsage = () => {
    if (serverId) router.push(`/server/${encodeURIComponent(serverId)}/usage`);
  };
  const currentCpu = status?.cpuHistory.at(-1)?.usage;
  const currentRam = usage?.memory;
  const latestTemperature = status?.temperatureHistory.at(-1)?.celsius;

  if (session.loading || !session.authenticated) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: server?.name ?? 'Server', headerShown: false }} />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
        <View style={styles.headerCopy}><Text style={styles.eyebrow}>SERVER OVERVIEW</Text>{server ? <Text style={styles.title}>{server.name}</Text> : <SkeletonBlock width="72%" height={22} />}</View>
      </View>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshServer} tintColor={colors.accent} />}>
        {!serverLoading && (serverError || !server) ? <ServerLoadErrorCard error={serverError} notFound={!serverError} onRetry={() => void loadServer()} /> : <>
          {server ? <View style={styles.summaryCard}>
            <View style={styles.summaryIcon}><Text style={styles.summaryGlyph}>S</Text></View>
            <Text style={styles.summaryLabel}>PUBLIC IP ADDRESS</Text>
            <Text style={styles.ip}>{server.publicIp || 'IP address unavailable'}</Text>
            <View style={styles.metaRow}><Text style={styles.metaLabel}>Provider</Text><Text style={styles.metaValue}>{server.provider || '—'}</Text></View>
            <View style={styles.metaRow}><Text style={styles.metaLabel}>Server type</Text><Text style={styles.metaValue}>{server.type || '—'}</Text></View>
          </View> : <SummarySkeleton />}

          <Pressable accessibilityRole="button" onPress={openUsage}>
            <View style={styles.sectionHeading}><View><Text style={styles.sectionTitle}>Current usage</Text><Text style={styles.sectionDescription}>Latest readings from this server.</Text></View><Text style={styles.chevron}>›</Text></View>
          </Pressable>
          <CurrentUsageCard title="RAM" value={currentRam ? `${currentRam.percentage}%` : undefined} detail={currentRam ? `${formatBytes(currentRam.usedBytes)} used of ${formatBytes(currentRam.totalBytes)}` : usageError || 'No current reading'} isLoading={usageLoading} onPress={openUsage} />
          <CurrentUsageCard title="CPU" value={currentCpu === undefined ? undefined : `${currentCpu.toFixed(1)}%`} detail={currentCpu === undefined ? statusError || 'No current reading' : 'Latest recorded reading'} isLoading={statusLoading} onPress={openUsage} />
          <CurrentUsageCard title="Temperature" value={latestTemperature === null || latestTemperature === undefined ? undefined : `${latestTemperature.toFixed(1)} °C`} detail={latestTemperature === null ? 'Temperature sensor unavailable' : latestTemperature === undefined ? statusError || 'No current reading' : 'Latest recorded reading'} isLoading={statusLoading} onPress={openUsage} />

          <Text style={[styles.sectionTitle, styles.manageTitle]}>Manage your server</Text>
          <Text style={styles.sectionDescription}>Choose an area to continue.</Text>
          {server ? <>
            <ManagementLink title="Applications" description="View app status, logs, files, and controls." icon="▦" onPress={() => router.push(`/server/${encodeURIComponent(server.id)}/apps`)} />
            <ManagementLink title="Processes & ports" description="Search running processes and see which apps use each port." icon="⌁" onPress={() => router.push(`/server/${encodeURIComponent(server.id)}/processes`)} />
            <ManagementLink title="File manager" description="Browse files and folders on this server." icon="▤" onPress={() => router.push(`/server/${encodeURIComponent(server.id)}/files`)} />
            <ManagementLink title="Commands" description="Run commands and review terminal sessions." icon="$" onPress={() => router.push(`/server/${encodeURIComponent(server.id)}/commands`)} />
            <ManagementLink title="System updates" description="Review available package updates." icon="↻" onPress={() => router.push(`/server/${encodeURIComponent(server.id)}/updates`)} />
            <ManagementLink title="Nginx configurations" description="Create and manage server website configurations." icon="⌘" onPress={() => router.push(`/server/${encodeURIComponent(server.id)}/webservices/configurations/nginx`)} />
            <ManagementLink title="SSL certificates" description="Review, issue, renew, or remove certificates." icon="◇" onPress={() => router.push(`/server/${encodeURIComponent(server.id)}/webservices/certificates`)} />
            <ManagementLink title="Server settings" description="View server configuration and details." icon="⚙" onPress={() => {}} />
          </> : <ManagementLinksSkeleton />}
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

// Explain why server details could not be loaded and offer a retry.
function ServerLoadErrorCard({ error, notFound, onRetry }: { error: string; notFound: boolean; onRetry: () => void }) {
  const isOffline = !notFound && typeof globalThis.navigator !== 'undefined' && globalThis.navigator.onLine === false;
  const title = notFound ? 'Server not found' : isOffline ? 'No internet connection' : 'Can’t connect to the server';
  const message = notFound
    ? 'This server may have been removed or is not available to your account.'
    : isOffline
      ? 'Your device appears to be offline. Reconnect to the internet, then try again.'
      : 'The server could not be reached. Check that it is online, then try again.';

  return <View style={styles.errorCard}>
    <View style={[styles.errorIcon, isOffline && styles.offlineIcon]}><Text style={styles.errorGlyph}>{isOffline ? '⌁' : '!'}</Text></View>
    <Text style={styles.errorTitle}>{title}</Text>
    <Text style={styles.errorDescription}>{message}</Text>
    {!!error && !isOffline && !notFound && <Text style={styles.errorDetail}>{error}</Text>}
    <Pressable accessibilityRole="button" onPress={onRetry} style={styles.errorRetry}><Text style={styles.errorRetryText}>Try again</Text></Pressable>
  </View>;
}

// Format byte counts for compact usage labels.
function formatBytes(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) { value /= 1024; unitIndex += 1; }
  return `${value.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

// Show a live metric that opens the server's usage history when tapped.
function CurrentUsageCard({ title, value, detail, isLoading, onPress }: { title: string; value?: string; detail: string; isLoading: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title} usage history`} onPress={onPress} style={styles.metricCard}>
    <View style={styles.metricCopy}><Text style={styles.metricTitle}>{title}</Text>{isLoading ? <SkeletonBlock width="46%" height={20} style={styles.metricValueSkeleton} /> : <Text style={styles.metricValue}>{value ?? '—'}</Text>}{isLoading ? <SkeletonBlock width="75%" height={11} style={styles.metricDetailSkeleton} /> : <Text style={styles.metricDetail}>{detail}</Text>}</View>
    <Text style={styles.chevron}>›</Text>
  </Pressable>;
}

// Render a server information card placeholder while the server record loads.
function SummarySkeleton() {
  return <View style={styles.summaryCard}>
    <SkeletonBlock width={42} height={42} style={styles.summarySkeletonIcon} />
    <SkeletonBlock width="42%" height={10} style={styles.summarySkeletonLabel} />
    <SkeletonBlock width="74%" height={20} style={styles.summarySkeletonIp} />
    <View style={styles.metaRow}><SkeletonBlock width="22%" height={12} /><SkeletonBlock width="30%" height={12} /></View>
    <View style={styles.metaRow}><SkeletonBlock width="22%" height={12} /><SkeletonBlock width="30%" height={12} /></View>
  </View>;
}

// Render management link placeholders that keep the page layout stable while the server loads.
function ManagementLinksSkeleton() {
  return <>{[0, 1, 2, 3, 4].map((item) => <View key={item} style={styles.linkCard}><SkeletonBlock width={42} height={42} style={styles.linkSkeletonIcon} /><View style={styles.linkSkeletonCopy}><SkeletonBlock width="58%" height={13} /><SkeletonBlock width="86%" height={10} style={styles.metricDetailSkeleton} /></View><SkeletonBlock width={10} height={18} /></View>)}</>;
}

// Render a neutral placeholder block used by the server detail loading layout.
function SkeletonBlock({ width, height, style }: { width: number | `${number}%`; height: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.skeletonBlock, { width, height }, style]} />;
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
  content: { padding: spacing.lg, paddingBottom: 36 },
  summaryCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 17, padding: 18, marginBottom: 25 },
  summaryIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  summarySkeletonIcon: { borderRadius: 12, marginBottom: 17 },
  summarySkeletonLabel: { marginBottom: 8 },
  summarySkeletonIp: { marginBottom: 18 },
  summaryGlyph: { color: colors.accent, fontSize: 19, fontWeight: '700' },
  summaryLabel: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1.1 },
  ip: { color: colors.foreground, fontSize: 18, fontWeight: '600', marginTop: 6, marginBottom: 18 },
  metaRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 11, marginTop: 10, flexDirection: 'row', justifyContent: 'space-between' },
  metaLabel: { color: colors.muted, fontSize: 12 },
  metaValue: { color: colors.foreground, fontSize: 12, fontWeight: '500', textTransform: 'capitalize' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle: { color: colors.foreground, fontSize: 17, fontWeight: '600' },
  sectionDescription: { color: colors.muted, fontSize: 12, marginTop: 5 },
  manageTitle: { marginTop: 20 },
  metricCard: { minHeight: 88, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 13, marginBottom: 10 },
  metricCopy: { flex: 1 },
  metricTitle: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  metricValue: { color: colors.foreground, fontSize: 20, fontWeight: '700', marginTop: 5 },
  metricValueSkeleton: { marginTop: 5 },
  metricDetail: { color: colors.muted, fontSize: 11, marginTop: 4 },
  metricDetailSkeleton: { marginTop: 7 },
  chevron: { color: colors.muted, fontSize: 27, marginLeft: spacing.md },
  linkCard: { minHeight: 76, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 10 },
  linkSkeletonIcon: { borderRadius: 12, marginRight: 13 },
  linkSkeletonCopy: { flex: 1, gap: 7 },
  linkIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  linkGlyph: { color: colors.accent, fontSize: 21 },
  linkCopy: { flex: 1 },
  linkTitle: { color: colors.foreground, fontSize: 14, fontWeight: '600' },
  linkDescription: { color: colors.muted, fontSize: 11, marginTop: 4 },
  errorCard: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 22, alignItems: 'center', gap: 11, marginTop: 8 },
  errorIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#3a2528', alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  offlineIcon: { backgroundColor: colors.iconSurface },
  errorGlyph: { color: '#ff8b8b', fontSize: 23, fontWeight: '700' },
  errorTitle: { color: colors.foreground, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  errorDescription: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  errorDetail: { color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' },
  errorRetry: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.iconSurface, marginTop: 4 },
  errorRetryText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  skeletonBlock: { backgroundColor: colors.iconSurface, borderRadius: 6, opacity: 0.8 },
});
