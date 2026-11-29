import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServerCommandLogs, type ServerCommandLog } from '@/services/servers';
import { ServerCommandHeader, ServerCommandMessage } from '@/components/server-command-ui';

// Show recent command execution history for one server.
export default function ServerCommandLogsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [logs, setLogs] = useState<ServerCommandLog[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load the latest command execution logs for this server.
  const loadLogs = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      setLogs(await getServerCommandLogs(session.token, serverId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load command logs.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverId, session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch logs when the session is authenticated.
  useEffect(() => {
    if (session.token) void loadLogs();
  }, [loadLogs, session.token]);

  // Refresh recent command logs.
  const refreshLogs = useCallback(() => {
    setRefreshing(true);
    void loadLogs();
  }, [loadLogs]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Command logs', headerShown: false }} />
    <ServerCommandHeader title="Command logs" onBack={() => router.back()} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshLogs} tintColor={colors.accent} />}>
      <Text style={styles.title}>Command history</Text>
      <Text style={styles.subtitle}>Recent commands and their results for this server.</Text>
      {loading ? <View style={styles.loadingCard}><ActivityIndicator color={colors.accent} /></View> : error ? <ServerCommandMessage title="Couldn’t load logs" message={error} actionLabel="Try again" onAction={refreshLogs} /> : logs.length ? logs.map((log) => <CommandLogCard key={log.id} log={log} expanded={expandedId === log.id} onPress={() => setExpandedId(expandedId === log.id ? null : log.id)} />) : <ServerCommandMessage title="No command logs yet" message="Commands run from this app will appear here with their output and status." />}
    </ScrollView>
  </SafeAreaView>;
}

// Render a command log row and optionally show its recorded output.
function CommandLogCard({ log, expanded, onPress }: { log: ServerCommandLog; expanded: boolean; onPress: () => void }) {
  const statusLabel = log.status.toUpperCase();
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress} style={styles.logCard}>
    <View style={styles.logHeading}><View style={styles.logCopy}><Text numberOfLines={1} style={styles.logName}>{log.commandName || log.command}</Text><Text style={styles.logDate}>{formatDate(log.runAt)}</Text></View><Text style={[styles.status, log.status.toLowerCase() === 'error' ? styles.statusError : styles.statusSuccess]}>{statusLabel}</Text></View>
    {log.commandName ? <Text numberOfLines={2} style={styles.command}>{log.command}</Text> : null}
    {expanded ? <View style={styles.outputBox}><Text style={styles.outputLabel}>OUTPUT</Text><Text selectable style={styles.output}>{log.output || 'No output recorded.'}</Text></View> : null}
    <Text style={styles.expandHint}>{expanded ? 'Tap to hide output' : 'Tap to view output'}</Text>
  </Pressable>;
}

// Format a command log timestamp for display.
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 36 },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700', marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 17 },
  loadingCard: { minHeight: 100, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderRadius: 14 },
  logCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 9 },
  logHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logCopy: { flex: 1 },
  logName: { color: colors.foreground, fontSize: 12, fontWeight: '700' },
  logDate: { color: colors.muted, fontSize: 9, marginTop: 5 },
  status: { overflow: 'hidden', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, fontSize: 8, fontWeight: '800' },
  statusSuccess: { color: colors.success, backgroundColor: '#35c98a1a' },
  statusError: { color: '#ff8f8f', backgroundColor: '#ff8f8f1a' },
  command: { color: colors.accent, backgroundColor: colors.background, borderRadius: 8, padding: 9, fontSize: 10, marginTop: 10 },
  outputBox: { backgroundColor: colors.background, borderRadius: 8, padding: 10, marginTop: 10 },
  outputLabel: { color: colors.muted, fontSize: 8, fontWeight: '700', letterSpacing: 0.8, marginBottom: 6 },
  output: { color: colors.foreground, fontSize: 10, lineHeight: 16 },
  expandHint: { color: colors.muted, fontSize: 9, marginTop: 9 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
