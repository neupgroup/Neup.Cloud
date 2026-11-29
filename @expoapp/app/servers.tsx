import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { getActiveServers, getServerConnectionStatuses, type Server } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Render the signed-in account's active servers using the cloud bridge API.
export default function ServersScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [connectivity, setConnectivity] = useState<Record<string, boolean>>({});

  const loadServers = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      setServers(await getActiveServers(session.token));
      setConnectivity({});
      void getServerConnectionStatuses(session.token)
        .then((statuses) => setConnectivity(Object.fromEntries(statuses.map((status) => [status.id, status.online]))))
        .catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load servers.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.token]);

  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  useEffect(() => {
    if (session.token) void loadServers();
  }, [session.token, loadServers]);

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        contentContainerStyle={styles.content}
        data={servers}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadServers(); }} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.eyebrow}>NEUP CLOUD</Text>
            <Text style={styles.title}>Servers</Text>
            <Text style={styles.subtitle}>Your active servers and their addresses.</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={loading ? styles.loadingMessage : styles.message}>
            {loading ? <ServerListSkeleton /> : <Text style={styles.messageText}>{error || 'No active servers found for this account.'}</Text>}
            {!!error && !loading && <Pressable onPress={() => { setLoading(true); void loadServers(); }}><Text style={styles.retry}>Try again</Text></Pressable>}
          </View>
        }
        renderItem={({ item }) => <ServerCard server={item} isOnline={connectivity[item.id] === true} onPress={() => router.push(`/server/${encodeURIComponent(item.id)}`)} />}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      />
    </SafeAreaView>
  );
}

// Keep the homepage server list layout visible while server data loads.
function ServerListSkeleton() {
  return <View accessibilityLabel="Loading servers" style={styles.skeletonList}>
    {[0, 1, 2].map((item) => <View key={item} style={styles.skeletonCard}>
      <View style={styles.skeletonCopy}><View style={[styles.skeletonBlock, styles.skeletonName]} /><View style={[styles.skeletonBlock, styles.skeletonIp]} /></View>
      <View style={[styles.skeletonBlock, styles.skeletonArrow]} />
    </View>)}
  </View>;
}

// Show the identifying details and connection state for one server.
function ServerCard({ server, isOnline, onPress }: { server: Server; isOnline: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Manage ${server.name}`} onPress={onPress} style={styles.card}>
      <View style={styles.initial}><Text style={styles.initialText}>{server.name.trim().charAt(0).toUpperCase() || 'S'}</Text></View>
      <View style={styles.cardCopy}>
        <View style={styles.serverHeading}><View accessibilityLabel={isOnline ? 'Server reachable' : 'Server not connected'} style={[styles.statusDot, isOnline && styles.statusDotOnline]} /><Text style={styles.serverName}>{server.name}</Text></View>
        <Text style={styles.ip}>{server.publicIp}</Text>
      </View>
      <Text accessibilityElementsHidden style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 40 },
  header: { marginBottom: spacing.lg },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 1.8, marginBottom: spacing.sm },
  title: { color: colors.foreground, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { color: colors.muted, fontSize: 14, marginTop: 7 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  initial: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  initialText: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  cardCopy: { flex: 1, gap: 5 },
  serverHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#8b9099' },
  statusDotOnline: { backgroundColor: '#37c978' },
  serverName: { color: colors.foreground, fontWeight: '600', fontSize: 17 },
  ip: { color: colors.muted, fontSize: 13 },
  arrow: { color: colors.muted, fontSize: 28, lineHeight: 30, marginLeft: spacing.md },
  message: { alignItems: 'center', padding: 28, gap: 12 },
  loadingMessage: { width: '100%', alignItems: 'stretch', padding: 0 },
  messageText: { color: colors.muted, textAlign: 'center', fontSize: 14 },
  retry: { color: colors.accent, fontWeight: '600' },
  skeletonList: { width: '100%', gap: spacing.md },
  skeletonCard: { width: '100%', minHeight: 78, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skeletonCopy: { flex: 1, gap: 9 },
  skeletonBlock: { backgroundColor: colors.iconSurface, borderRadius: 6, opacity: 0.8 },
  skeletonName: { width: '58%', height: 16 },
  skeletonIp: { width: '38%', height: 12 },
  skeletonArrow: { width: 10, height: 18, marginLeft: spacing.md },
});
