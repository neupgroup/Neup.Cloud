import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getLiveCommandInstances, type LiveCommandInstance } from '@/services/servers';
import { ServerCommandHeader, ServerCommandMessage } from '@/components/server-command-ui';

// List existing live terminal sessions for the selected server.
export default function LiveCommandInstancesScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [instances, setInstances] = useState<LiveCommandInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load live terminal sessions from the server command API.
  const loadInstances = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      setInstances(await getLiveCommandInstances(session.token, serverId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load live sessions.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverId, session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch sessions after authentication is ready.
  useEffect(() => {
    if (session.token) void loadInstances();
  }, [loadInstances, session.token]);

  // Refresh the session list.
  const refreshInstances = useCallback(() => {
    setRefreshing(true);
    void loadInstances();
  }, [loadInstances]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Live terminal', headerShown: false }} />
    <ServerCommandHeader title="Live terminal" onBack={() => router.back()} right={<Pressable accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId ?? '')}/commands/live/new`)} style={styles.newButton}><Text style={styles.newButtonText}>＋ New</Text></Pressable>} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshInstances} tintColor={colors.accent} />}>
      <Text style={styles.title}>Terminal sessions</Text>
      <Text style={styles.subtitle}>Continue a previous session or start a new one.</Text>
      {loading ? <View style={styles.loadingCard}><ActivityIndicator color={colors.accent} /></View> : error ? <ServerCommandMessage title="Couldn’t load sessions" message={error} actionLabel="Try again" onAction={refreshInstances} /> : instances.length ? instances.map((instance) => <Pressable key={instance.id} accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId ?? '')}/commands/live/new?instance=${encodeURIComponent(instance.id)}`)} style={styles.instanceCard}>
        <View style={styles.instanceIcon}><Text style={styles.instanceGlyph}>›_</Text></View>
        <View style={styles.instanceCopy}><Text numberOfLines={1} style={styles.instanceName}>Session {instance.id.slice(0, 8)}</Text><Text style={styles.instanceMeta}>{instance.cwd || '~'} · {formatDate(instance.createdAt)}</Text></View>
        <View style={[styles.statusDot, instance.status === 'ended' && styles.statusDotEnded]} />
      </Pressable>) : <ServerCommandMessage title="No terminal sessions yet" message="Start a live terminal session to run commands and move between directories." actionLabel="Start a session" onAction={() => router.push(`/server/${encodeURIComponent(serverId ?? '')}/commands/live/new`)} />}
    </ScrollView>
  </SafeAreaView>;
}

// Format a session creation timestamp for the list.
function formatDate(value?: string) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 36 },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700', marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 17 },
  newButton: { backgroundColor: colors.iconSurface, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9 },
  newButtonText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  loadingCard: { minHeight: 100, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderRadius: 14 },
  instanceCard: { minHeight: 72, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 12, marginBottom: 9 },
  instanceIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  instanceGlyph: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  instanceCopy: { flex: 1 },
  instanceName: { color: colors.foreground, fontSize: 13, fontWeight: '600' },
  instanceMeta: { color: colors.muted, fontSize: 10, marginTop: 5 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success, marginLeft: 10 },
  statusDotEnded: { backgroundColor: colors.muted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
