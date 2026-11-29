import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServerProcesses, killServerProcess, type ServerProcess, type ServerProcessConnection, type ServerProcessOverview } from '@/services/servers';

// Show running processes, port bindings, application matches, and process controls for one server.
export default function ServerProcessesScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [overview, setOverview] = useState<ServerProcessOverview>({ processes: [], connections: [] });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [killingPid, setKillingPid] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Fetch process and port data from the authenticated bridge API.
  const loadProcesses = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      setOverview(await getServerProcesses(session.token, serverId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load server processes.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load process data after authentication is ready.
  useEffect(() => {
    if (session.token) void loadProcesses();
  }, [loadProcesses, session.token]);

  // Filter process rows and port bindings by all useful searchable fields.
  const { processes, connections } = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return overview;
    return {
      processes: overview.processes.filter((process) => matchesProcess(process, query)),
      connections: overview.connections.filter((connection) => matchesConnection(connection, query)),
    };
  }, [overview, search]);

  // Confirm termination, stop the selected PID, and refresh the server inventory.
  function confirmKill(process: ServerProcess) {
    Alert.alert('Kill process?', `Stop ${process.name} (PID ${process.pid})?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Kill process', style: 'destructive', onPress: () => void killProcess(process.pid) },
    ]);
  }

  // Stop one process through the authorized process endpoint.
  async function killProcess(pid: string) {
    if (!session.token || !serverId) return;
    setKillingPid(pid);
    setError('');
    try {
      await killServerProcess(session.token, serverId, pid);
      setOverview((current) => ({
        processes: current.processes.filter((process) => process.pid !== pid),
        connections: current.connections.filter((connection) => connection.pid !== pid),
      }));
      Alert.alert('Process stopped', `Process ${pid} was terminated.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to stop this process.');
    } finally {
      setKillingPid(null);
    }
  }

  // Refresh data from the pull gesture.
  const refreshProcesses = useCallback(() => {
    setRefreshing(true);
    void loadProcesses();
  }, [loadProcesses]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Processes', headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>SERVER MANAGEMENT</Text><Text style={styles.headerTitle}>Processes</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh processes" onPress={refreshProcesses} style={styles.refreshButton}><Text style={styles.refreshText}>↻</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshProcesses} tintColor={colors.accent} />}>
      <Text style={styles.title}>Processes & ports</Text>
      <Text style={styles.subtitle}>See what is running, which applications own listening ports, and stop unwanted processes.</Text>
      <View style={styles.summaryRow}>
        <SummaryCard label="Processes" value={overview.processes.length} />
        <SummaryCard label="Listening ports" value={overview.connections.filter((connection) => connection.state.toUpperCase() === 'LISTEN').length} />
      </View>
      <TextInput
        accessibilityLabel="Search processes and ports"
        value={search}
        onChangeText={setSearch}
        placeholder="Search app, process, PID, port..."
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.search}
      />
      {error ? <View style={styles.errorCard}><Text style={styles.errorTitle}>Couldn’t load processes</Text><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void loadProcesses(); }} style={styles.retryButton}><Text style={styles.retryText}>Try again</Text></Pressable></View> : null}
      {loading ? <LoadingSkeleton /> : <>
        <SectionHeading title="Port usage" count={connections.length} />
        {overview.connectionError ? <Text style={styles.mappingError}>{overview.connectionError}</Text> : null}
        {connections.length ? connections.map((connection, index) => <PortCard key={`${connection.protocol}-${connection.localAddress}-${connection.port}-${connection.pid}-${index}`} connection={connection} />) : <EmptyCard title={search ? 'No matching port bindings' : 'No port bindings found'} detail={search ? 'Try a different search term.' : 'Listening ports will appear here when a process opens a network socket.'} />}
        <SectionHeading title="Running processes" count={processes.length} />
        {processes.length ? processes.map((process) => <ProcessCard key={process.pid} process={process} killing={killingPid === process.pid} onKill={() => confirmKill(process)} />) : <EmptyCard title={search ? 'No matching processes' : 'No processes found'} detail={search ? 'Try a different search term.' : 'The server did not return any running processes.'} />}
      </>}
    </ScrollView>
  </SafeAreaView>;
}

// Match searchable process metadata against the user's query.
function matchesProcess(process: ServerProcess, query: string) {
  return [process.pid, process.user, process.cpu, process.memory, process.name].some((value) => value.toLowerCase().includes(query));
}

// Match searchable network and application metadata against the user's query.
function matchesConnection(connection: ServerProcessConnection, query: string) {
  return [connection.application?.name, connection.process, connection.command, connection.pid, connection.port, connection.protocol, connection.state, connection.localAddress, connection.peerAddress]
    .some((value) => value?.toLowerCase().includes(query));
}

// Display one compact inventory metric.
function SummaryCard({ label, value }: { label: string; value: number }) {
  return <View style={styles.summaryCard}><Text style={styles.summaryLabel}>{label}</Text><Text style={styles.summaryValue}>{value}</Text></View>;
}

// Show a section title and the number of matching records.
function SectionHeading({ title, count }: { title: string; count: number }) {
  return <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.sectionCount}>{count}</Text></View>;
}

// Present a port binding with its detected application and process details.
function PortCard({ connection }: { connection: ServerProcessConnection }) {
  const listening = connection.state.toUpperCase() === 'LISTEN';
  return <View style={styles.card}>
    <View style={styles.cardTop}><View style={styles.portIcon}><Text style={styles.portIconText}>↔</Text></View><View style={styles.cardMain}><Text numberOfLines={1} style={styles.cardTitle}>{connection.application?.name || connection.process || 'Unknown process'}</Text><Text numberOfLines={2} style={styles.cardSub}>{connection.command || connection.process} · PID {connection.pid}</Text></View><Text style={[styles.stateBadge, listening ? styles.listeningBadge : styles.connectionBadge]}>{connection.state}</Text></View>
    <View style={styles.portDetails}><Text style={styles.portNumber}>{connection.port}</Text><Text style={styles.protocol}>{connection.protocol}</Text><Text numberOfLines={1} style={styles.address}>{connection.localAddress}:{connection.port}</Text></View>
    {!connection.application ? <Text style={styles.mappingNote}>Application mapping unavailable; showing the process that owns this port.</Text> : null}
  </View>;
}

// Present CPU and memory use with a confirmed kill action.
function ProcessCard({ process, killing, onKill }: { process: ServerProcess; killing: boolean; onKill: () => void }) {
  return <View style={styles.card}>
    <View style={styles.cardTop}><View style={styles.processIcon}><Text style={styles.processIconText}>▦</Text></View><View style={styles.cardMain}><Text numberOfLines={2} style={styles.cardTitle}>{process.name}</Text><Text style={styles.cardSub}>PID {process.pid} · {process.user}</Text></View></View>
    <View style={styles.processMeta}><Text style={styles.metaPill}>CPU {process.cpu}</Text><Text style={styles.metaPill}>RAM {process.memory}%</Text><Pressable accessibilityRole="button" disabled={killing} onPress={onKill} style={[styles.killButton, killing && styles.disabled]}>{killing ? <ActivityIndicator size="small" color="#ff8f8f" /> : <Text style={styles.killText}>Kill</Text>}</Pressable></View>
  </View>;
}

// Display stable placeholder cards while the process inventory is loading.
function LoadingSkeleton() {
  return <View accessibilityLabel="Loading processes"><View style={styles.skeletonCard}><View style={[styles.skeletonLine, { width: '56%' }]} /><View style={[styles.skeletonLine, { width: '82%', marginTop: 11 }]} /><View style={[styles.skeletonLine, { width: '36%', marginTop: 16 }]} /></View><View style={styles.skeletonCard}><View style={[styles.skeletonLine, { width: '66%' }]} /><View style={[styles.skeletonLine, { width: '76%', marginTop: 11 }]} /></View></View>;
}

// Explain why a list is empty or contains no search matches.
function EmptyCard({ title, detail }: { title: string; detail: string }) {
  return <View style={styles.emptyCard}><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{detail}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 30, lineHeight: 33, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  headerTitle: { color: colors.foreground, fontSize: 18, fontWeight: '700', marginTop: 3 },
  refreshButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' },
  refreshText: { color: colors.accent, fontSize: 23 },
  content: { padding: spacing.lg, paddingBottom: 42 },
  title: { color: colors.foreground, fontSize: 23, fontWeight: '700', marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 6, marginBottom: 15 },
  summaryRow: { flexDirection: 'row', gap: 9, marginBottom: 12 },
  summaryCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 13 },
  summaryLabel: { color: colors.muted, fontSize: 9 },
  summaryValue: { color: colors.foreground, fontSize: 20, fontWeight: '700', marginTop: 6 },
  search: { minHeight: 44, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 11, color: colors.foreground, paddingHorizontal: 12, fontSize: 11, marginBottom: 13 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 9 },
  sectionTitle: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  sectionCount: { color: colors.muted, fontSize: 9, backgroundColor: colors.surface, borderRadius: 8, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 13, marginBottom: 9 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  portIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' },
  portIconText: { color: colors.accent, fontSize: 18 },
  processIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#35c98a20', alignItems: 'center', justifyContent: 'center' },
  processIconText: { color: colors.success, fontSize: 15 },
  cardMain: { flex: 1, minWidth: 0 },
  cardTitle: { color: colors.foreground, fontSize: 11, fontWeight: '700' },
  cardSub: { color: colors.muted, fontSize: 9, marginTop: 4 },
  stateBadge: { overflow: 'hidden', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 4, fontSize: 8, fontWeight: '700' },
  listeningBadge: { color: colors.success, backgroundColor: '#35c98a20' },
  connectionBadge: { color: colors.accent, backgroundColor: '#4b9bff20' },
  portDetails: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  portNumber: { color: colors.foreground, fontSize: 13, fontWeight: '800' },
  protocol: { color: colors.accent, fontSize: 8, fontWeight: '800', backgroundColor: colors.iconSurface, borderRadius: 5, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 4 },
  address: { flex: 1, color: colors.muted, fontSize: 9, textAlign: 'right' },
  mappingNote: { color: colors.muted, fontSize: 8, marginTop: 8 },
  mappingError: { color: '#ffbd72', fontSize: 9, lineHeight: 14, marginBottom: 8 },
  processMeta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12 },
  metaPill: { color: colors.muted, fontSize: 8, backgroundColor: colors.iconSurface, borderRadius: 6, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 5 },
  killButton: { minWidth: 52, minHeight: 28, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto', backgroundColor: '#ff6b6b1c', borderRadius: 7, paddingHorizontal: 10 },
  killText: { color: '#ff8f8f', fontSize: 9, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  skeletonCard: { height: 105, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 14, marginBottom: 9 },
  skeletonLine: { height: 10, borderRadius: 5, backgroundColor: colors.iconSurface },
  emptyCard: { minHeight: 100, alignItems: 'center', justifyContent: 'center', padding: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, marginBottom: 9 },
  emptyTitle: { color: colors.foreground, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 6 },
  errorCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: '#ff858850', borderRadius: 13, padding: 14, marginBottom: 11 },
  errorTitle: { color: '#ff8f8f', fontSize: 11, fontWeight: '700' },
  errorText: { color: colors.muted, fontSize: 9, lineHeight: 14, marginTop: 5 },
  retryButton: { alignSelf: 'flex-start', backgroundColor: colors.iconSurface, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 7, marginTop: 10 },
  retryText: { color: colors.accent, fontSize: 9, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
