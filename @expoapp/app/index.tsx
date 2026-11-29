import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { getServers, type Server } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Render the signed-in account's server overview using the cloud bridge API.
export default function HomeScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadServers = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      setServers(await getServers(session.token));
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

  if (session.loading || !session.authenticated) {
    return <SafeAreaView style={styles.safe}><View style={styles.message}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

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
            <Text style={styles.title}>Your infrastructure</Text>
            <Text style={styles.subtitle}>Manage your servers from anywhere.</Text>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Servers</Text>
              <Text style={styles.count}>{servers.length}</Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.message}>
            {loading ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.messageText}>{error || 'No servers found for this account.'}</Text>}
            {!!error && !loading && <Pressable onPress={() => { setLoading(true); void loadServers(); }}><Text style={styles.retry}>Try again</Text></Pressable>}
          </View>
        }
        renderItem={({ item }) => <ServerCard server={item} onPress={() => router.push(`/server/${encodeURIComponent(item.id)}`)} />}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      />
    </SafeAreaView>
  );
}

// Show the identifying details and connection state for one server.
function ServerCard({ server, onPress }: { server: Server; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Manage ${server.name}`} onPress={onPress} style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.serverIcon}><Text style={styles.serverIconText}>S</Text></View>
        <View style={styles.status}><View style={styles.statusDot} /><Text style={styles.statusText}>AVAILABLE</Text></View>
      </View>
      <Text style={styles.serverName}>{server.name}</Text>
      <Text style={styles.ip}>{server.publicIp}</Text>
      <View style={styles.cardFooter}>
        <Text style={styles.provider}>{server.provider || server.type}</Text>
        <Text style={styles.manage}>MANAGE  ›</Text>
      </View>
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
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 30 },
  sectionTitle: { color: colors.foreground, fontSize: 18, fontWeight: '600' },
  count: { color: colors.muted, backgroundColor: colors.surface, borderRadius: 12, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 3, fontSize: 12 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: spacing.md },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 17 },
  serverIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' },
  serverIconText: { color: colors.accent, fontSize: 17, fontWeight: '700' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  statusText: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.7 },
  serverName: { color: colors.foreground, fontWeight: '600', fontSize: 17 },
  ip: { color: colors.muted, fontSize: 13, marginTop: 5 },
  cardFooter: { borderTopColor: colors.border, borderTopWidth: 1, marginTop: 17, paddingTop: 13, flexDirection: 'row', justifyContent: 'space-between' },
  provider: { color: colors.muted, fontSize: 12, textTransform: 'capitalize' },
  manage: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  message: { alignItems: 'center', padding: 28, gap: 12 },
  messageText: { color: colors.muted, textAlign: 'center', fontSize: 14 },
  retry: { color: colors.accent, fontWeight: '600' },
});
