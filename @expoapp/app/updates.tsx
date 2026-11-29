import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServers, getServerUpdates, type PackageUpdate, type Server } from '@/services/servers';

// Show available system package updates across the account's servers.
export default function UpdatesScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [servers, setServers] = useState<Server[]>([]);
  const [updatesByServer, setUpdatesByServer] = useState<Record<string, PackageUpdate[]>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Fetch each server's update list without hiding failures for other servers.
  const loadUpdates = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      const serverList = await getServers(session.token);
      setServers(serverList);
      const results = await Promise.all(serverList.map(async (server) => {
        try { return [server.id, await getServerUpdates(session.token!, server.id)] as const; }
        catch { return [server.id, []] as const; }
      }));
      setUpdatesByServer(Object.fromEntries(results));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load system updates.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.token]);

  // Redirect unauthenticated sessions to sign in.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load updates after the session becomes available.
  useEffect(() => {
    if (session.token) void loadUpdates();
  }, [session.token, loadUpdates]);

  const totalUpdates = Object.values(updatesByServer).reduce((sum, updates) => sum + updates.length, 0);

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Updates', headerShown: false }} />
    <FlatList
      data={servers}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadUpdates(); }} />}
      ListHeaderComponent={<View style={styles.header}><Text style={styles.eyebrow}>MAINTENANCE</Text><Text style={styles.title}>System updates</Text><Text style={styles.subtitle}>{loading ? 'Checking your servers…' : `${totalUpdates} package update${totalUpdates === 1 ? '' : 's'} available`}</Text></View>}
      ListEmptyComponent={<View style={styles.empty}>{loading ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.muted}>{error || 'No servers are available for update checks.'}</Text>}</View>}
      renderItem={({ item }) => <ServerUpdateCard server={item} updates={updatesByServer[item.id] ?? []} onPress={() => router.push(`/server/${encodeURIComponent(item.id)}`)} />}
    />
  </SafeAreaView>;
}

// Summarize updates found on one server.
function ServerUpdateCard({ server, updates, onPress }: { server: Server; updates: PackageUpdate[]; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.serverCard}>
    <View style={styles.serverTop}><Text numberOfLines={1} style={styles.serverName}>{server.name}</Text><Text style={[styles.badge, updates.length ? styles.badgeWarning : styles.badgeOkay]}>{updates.length ? `${updates.length} updates` : 'Up to date'}</Text></View>
    <Text style={styles.serverMeta}>{server.publicIp || server.provider}</Text>
    {updates.slice(0, 4).map((update) => <View key={update.name} style={styles.updateRow}><Text numberOfLines={1} style={styles.packageName}>{update.name}</Text><Text numberOfLines={1} style={styles.version}>{update.currentVersion} → {update.newVersion}</Text></View>)}
    {updates.length > 4 ? <Text style={styles.more}>+{updates.length - 4} more</Text> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 28, flexGrow: 1 },
  header: { marginBottom: 18 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 25, fontWeight: '700', marginTop: 5 },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 6 },
  serverCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 10 },
  serverTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  serverName: { color: colors.foreground, flex: 1, fontSize: 14, fontWeight: '700' },
  badge: { overflow: 'hidden', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 4, fontSize: 9, fontWeight: '700' },
  badgeWarning: { color: '#fbbf24', backgroundColor: '#fbbf241a' },
  badgeOkay: { color: colors.success, backgroundColor: '#35c98a1a' },
  serverMeta: { color: colors.muted, fontSize: 10, marginTop: 5, marginBottom: 8 },
  updateRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, marginTop: 7 },
  packageName: { color: colors.foreground, fontSize: 11, fontWeight: '600' },
  version: { color: colors.muted, fontSize: 9, marginTop: 3 },
  more: { color: colors.accent, fontSize: 10, marginTop: 8 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 },
});
