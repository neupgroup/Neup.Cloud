import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServerUpdates, getServers, type PackageUpdate } from '@/services/servers';

// Show available system package updates for one server.
export default function ServerUpdatesScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [serverName, setServerName] = useState('Server updates');
  const [updates, setUpdates] = useState<PackageUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load the selected server name and its available system updates.
  const loadUpdates = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      const [servers, packageUpdates] = await Promise.all([
        getServers(session.token),
        getServerUpdates(session.token, serverId),
      ]);
      setServerName(servers.find((server) => server.id === serverId)?.name ?? 'Server updates');
      setUpdates(packageUpdates);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load server updates.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverId, session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load the update list after authentication is ready.
  useEffect(() => {
    if (session.token) void loadUpdates();
  }, [loadUpdates, session.token]);

  // Refresh the update list from the pull gesture or toolbar button.
  const refreshUpdates = useCallback(() => {
    setRefreshing(true);
    void loadUpdates();
  }, [loadUpdates]);

  if (session.loading || !session.authenticated) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: serverName, headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>SERVER</Text><Text numberOfLines={1} style={styles.headerTitle}>{serverName}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh updates" onPress={refreshUpdates} style={styles.refreshButton}><Text style={styles.refreshText}>↻</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshUpdates} tintColor={colors.accent} />}>
      <Text style={styles.title}>System updates</Text>
      <Text style={styles.subtitle}>{loading ? 'Checking available package updates…' : error ? 'Update check failed' : updates.length ? `${updates.length} package update${updates.length === 1 ? '' : 's'} available` : 'This server is up to date.'}</Text>
      {loading ? <View style={styles.stateCard}><ActivityIndicator color={colors.accent} /></View> : error ? <View style={styles.stateCard}><Text style={styles.stateTitle}>Couldn’t load updates</Text><Text style={styles.muted}>{error}</Text><Pressable accessibilityRole="button" onPress={refreshUpdates} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> : updates.length ? updates.map((update) => <PackageUpdateCard key={`${update.name}-${update.architecture}`} update={update} onPress={() => router.push(`/server/${encodeURIComponent(serverId ?? '')}/updates/${encodeURIComponent(update.name)}`)} />) : <View style={styles.stateCard}><View style={styles.successIcon}><Text style={styles.successGlyph}>✓</Text></View><Text style={styles.stateTitle}>All caught up</Text><Text style={styles.muted}>There are no package updates available for this server.</Text></View>}
    </ScrollView>
  </SafeAreaView>;
}

// Render a package and its current and available versions.
function PackageUpdateCard({ update, onPress }: { update: PackageUpdate; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.updateCard}>
    <View style={styles.packageHeading}><View style={styles.packageIcon}><Text style={styles.packageGlyph}>↑</Text></View><View style={styles.packageCopy}><Text numberOfLines={1} style={styles.packageName}>{update.name}</Text><Text style={styles.architecture}>{update.architecture}</Text></View><View style={styles.availableBadge}><Text style={styles.availableText}>UPDATE</Text></View></View>
    <View style={styles.versionRow}><Version label="CURRENT" value={update.currentVersion} /><Text style={styles.versionArrow}>→</Text><Version label="AVAILABLE" value={update.newVersion} highlighted /></View>
    {update.path ? <Text numberOfLines={2} style={styles.packagePath}>{update.path}</Text> : null}
    <Text style={styles.openHint}>View package details ›</Text>
  </Pressable>;
}

// Display a package version with a small descriptive label.
function Version({ label, value, highlighted = false }: { label: string; value: string; highlighted?: boolean }) {
  return <View style={styles.versionBlock}><Text style={styles.versionLabel}>{label}</Text><Text numberOfLines={1} style={[styles.versionValue, highlighted && styles.versionValueHighlighted]}>{value || '—'}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  headerTitle: { color: colors.foreground, fontSize: 18, fontWeight: '700', marginTop: 3 },
  refreshButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  refreshText: { color: colors.accent, fontSize: 23 },
  content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700', marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 6, marginBottom: 18 },
  updateCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 15, marginBottom: 10 },
  packageHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  packageIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' },
  packageGlyph: { color: colors.accent, fontSize: 21, fontWeight: '700' },
  packageCopy: { flex: 1 },
  packageName: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  architecture: { color: colors.muted, fontSize: 10, marginTop: 3 },
  availableBadge: { backgroundColor: '#fbbf241a', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  availableText: { color: '#fbbf24', fontSize: 8, fontWeight: '800', letterSpacing: 0.6 },
  versionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 14, paddingTop: 12 },
  versionBlock: { flex: 1 },
  versionLabel: { color: colors.muted, fontSize: 8, fontWeight: '700', letterSpacing: 0.8 },
  versionValue: { color: colors.foreground, fontSize: 11, fontWeight: '600', marginTop: 5 },
  versionValueHighlighted: { color: colors.accent },
  versionArrow: { color: colors.muted, fontSize: 17 },
  packagePath: { color: colors.muted, fontSize: 9, marginTop: 11 },
  openHint: { color: colors.accent, fontSize: 10, fontWeight: '600', marginTop: 12 },
  stateCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 22, minHeight: 135, alignItems: 'center', justifyContent: 'center', gap: 9 },
  stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  successIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#35c98a1a', alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  successGlyph: { color: colors.success, fontSize: 20, fontWeight: '700' },
  retry: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, backgroundColor: colors.iconSurface, marginTop: 3 },
  retryText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
