import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { getNginxConfigurations, type NginxConfiguration } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// List Nginx configurations available on one server.
export default function NginxConfigurationsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [configurations, setConfigurations] = useState<NginxConfiguration[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load server Nginx configuration files through the bridge API.
  const loadConfigurations = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      setConfigurations(await getNginxConfigurations(session.token, serverId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load Nginx configurations.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch the configuration list when the session is ready.
  useEffect(() => {
    if (session.token) void loadConfigurations();
  }, [loadConfigurations, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Nginx configurations', headerShown: false }} />
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><View style={styles.headerCopy}><Text style={styles.eyebrow}>WEBSERVICES</Text><Text style={styles.title}>Nginx configurations</Text></View><Pressable accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/webservices/configurations/nginx/new`)} style={styles.addButton}><Text style={styles.addText}>＋</Text></Pressable></View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadConfigurations(); }} />}>
      {loading ? <View accessibilityLabel="Loading configurations">{[0, 1, 2].map((item) => <View key={item} style={styles.skeletonCard}><View style={[styles.skeleton, { width: '54%', height: 14 }]} /><View style={[styles.skeleton, { width: '83%', height: 9, marginTop: 11 }]} /></View>)}</View> : error ? <StateCard title="Couldn’t load configurations" message={error} actionLabel="Try again" onAction={() => { setLoading(true); void loadConfigurations(); }} /> : configurations.length ? configurations.map((config) => <Pressable key={config.id} accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/webservices/configurations/nginx/${encodeURIComponent(config.id || config.name || '')}`)} style={styles.card}><View style={styles.cardHeading}><Text numberOfLines={1} style={styles.cardTitle}>{config.name || config.id}</Text><Text style={[styles.badge, config.isSynced ? styles.enabled : styles.draft]}>{config.isSynced ? 'Enabled' : 'Available'}</Text></View><Text style={styles.cardDetail}>{config.value?.domainName || 'No domain detected'}</Text><Text style={styles.cardFoot}>Nginx site configuration <Text style={styles.chevron}>›</Text></Text></Pressable>) : <StateCard title="No Nginx configurations" message="Create a site configuration to add a domain or route traffic through this server." actionLabel="Create configuration" onAction={() => router.push(`/server/${encodeURIComponent(serverId)}/webservices/configurations/nginx/new`)} />}
    </ScrollView>
  </SafeAreaView>;
}

// Render an empty, error, or action-required state.
function StateCard({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel: string; onAction: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateMessage}>{message}</Text><Pressable accessibilityRole="button" onPress={onAction} style={styles.actionButton}><Text style={styles.actionText}>{actionLabel}</Text></Pressable></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }, backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 30, lineHeight: 33, marginTop: -4 }, headerCopy: { flex: 1 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }, title: { color: colors.foreground, fontSize: 18, fontWeight: '700', marginTop: 3 }, addButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' }, addText: { color: colors.accent, fontSize: 24 }, content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 }, card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 9 }, cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, cardTitle: { flex: 1, color: colors.foreground, fontSize: 14, fontWeight: '700' }, badge: { fontSize: 8, fontWeight: '700', overflow: 'hidden', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 5 }, enabled: { color: '#37c978', backgroundColor: '#37c97820' }, draft: { color: colors.muted, backgroundColor: colors.iconSurface }, cardDetail: { color: colors.muted, fontSize: 11, marginTop: 9 }, cardFoot: { color: colors.muted, fontSize: 9, marginTop: 13 }, chevron: { color: colors.accent, fontSize: 18, marginLeft: 4 }, skeletonCard: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 15, marginBottom: 9 }, skeleton: { backgroundColor: colors.iconSurface, borderRadius: 6 }, stateCard: { flex: 1, minHeight: 190, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 20, justifyContent: 'center', alignItems: 'center', gap: 9 }, stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' }, stateMessage: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' }, actionButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 14, paddingVertical: 10, marginTop: 5 }, actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' }, center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
