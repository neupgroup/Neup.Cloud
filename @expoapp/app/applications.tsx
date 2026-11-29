import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServers, getServerApplications, type Server, type ServerApplication } from '@/services/servers';

// List applications for the server selected by the `server` query parameter.
export default function ApplicationsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { server } = useLocalSearchParams<{ server?: string }>();
  const serverId = Array.isArray(server) ? server[0] : server;
  const [servers, setServers] = useState<Server[]>([]);
  const [applications, setApplications] = useState<ServerApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load the server name and its mapped applications.
  const loadApplications = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      const serverList = await getServers(session.token);
      setServers(serverList);
      if (!serverId) {
        setApplications([]);
      } else {
        setApplications(await getServerApplications(session.token, serverId));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load applications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverId, session.token]);

  // Redirect unauthenticated sessions to sign in.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Reload data when the selected server or session changes.
  useEffect(() => {
    if (session.token) void loadApplications();
  }, [session.token, loadApplications]);

  const selectedServer = servers.find((item) => item.id === serverId);

  if (session.loading || !session.authenticated) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Applications', headerShown: false }} />
    <View style={styles.header}><Text style={styles.eyebrow}>SERVER</Text><Text style={styles.title}>Applications</Text><Text style={styles.subtitle}>{selectedServer?.name ?? (serverId ? 'Selected server' : 'Choose a server to view its applications.')}</Text></View>
    {!serverId ? <FlatList
      data={servers}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<View style={styles.center}>{loading ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.muted}>{error || 'No servers found.'}</Text>}</View>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.replace(`/applications?server=${encodeURIComponent(item.id)}`)} style={styles.serverCard}><Text style={styles.cardTitle}>{item.name}</Text><Text style={styles.cardSubtitle}>{item.publicIp || item.provider}</Text><Text style={styles.chevron}>Choose server ›</Text></Pressable>}
    /> : <FlatList
      data={applications}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadApplications(); }} />}
      ListEmptyComponent={<View style={styles.empty}>{loading ? <ActivityIndicator color={colors.accent} /> : <><Text style={styles.emptyTitle}>{error ? 'Couldn’t load applications' : 'No applications found'}</Text><Text style={styles.muted}>{error || 'There are no applications assigned to this server.'}</Text>{error ? <Pressable onPress={() => { setLoading(true); void loadApplications(); }}><Text style={styles.retry}>Try again</Text></Pressable> : null}</>}</View>}
      renderItem={({ item }) => <ApplicationCard application={item} onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/apps`)} />}
    />}
  </SafeAreaView>;
}

// Show one application entry with its configured runtime and location.
function ApplicationCard({ application, onPress }: { application: ServerApplication; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.applicationCard}>
    <View style={styles.appIcon}><Text style={styles.appIconText}>{application.name.slice(0, 1).toUpperCase()}</Text></View>
    <View style={styles.appCopy}><Text numberOfLines={1} style={styles.cardTitle}>{application.name}</Text><Text numberOfLines={1} style={styles.cardSubtitle}>{application.language || 'Application'}{application.location ? ` · ${application.location}` : ''}</Text></View>
    <Text style={styles.chevron}>›</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700', marginTop: 4 },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 5 },
  list: { padding: spacing.lg, paddingBottom: spacing.md, flexGrow: 1 },
  serverCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15, marginBottom: 10 },
  applicationCard: { minHeight: 68, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 12, marginBottom: 9, gap: 11 },
  appIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.iconSurface },
  appIconText: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  appCopy: { flex: 1 },
  cardTitle: { color: colors.foreground, fontSize: 14, fontWeight: '600' },
  cardSubtitle: { color: colors.muted, fontSize: 11, marginTop: 5 },
  chevron: { color: colors.accent, fontSize: 11, fontWeight: '600', marginTop: 8 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 9 },
  muted: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  emptyTitle: { color: colors.foreground, fontSize: 15, fontWeight: '600' },
  retry: { color: colors.accent, fontSize: 12, fontWeight: '600', marginTop: 5 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
