import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { getServerApplications, type ServerApplication } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Show applications registered on a selected server and link into their detail views.
export default function ServerAppsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [applications, setApplications] = useState<ServerApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Load applications that are mapped to this server.
  const loadApplications = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      setApplications(await getServerApplications(session.token, serverId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load applications.');
    } finally {
      setLoading(false);
    }
  }, [serverId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load server applications after the session is ready.
  useEffect(() => {
    if (session.token) void loadApplications();
  }, [loadApplications, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Applications', headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>SERVER</Text><Text style={styles.title}>Applications</Text></View>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/applications/add`)} style={styles.addButton}><Text style={styles.addText}>＋</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {loading ? <ApplicationListSkeleton /> : error ? <View style={styles.stateCard}><Text style={styles.stateTitle}>Couldn’t load applications</Text><Text style={styles.stateText}>{error}</Text><Pressable onPress={() => { setLoading(true); void loadApplications(); }} style={styles.actionButton}><Text style={styles.actionText}>Try again</Text></Pressable></View> : applications.length ? applications.map((application) => <Pressable key={application.id} accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/applications/${encodeURIComponent(application.id)}`)} style={styles.appCard}>
        <View style={styles.appIcon}><Text style={styles.appGlyph}>{application.name.trim().charAt(0).toUpperCase() || 'A'}</Text></View>
        <View style={styles.appCopy}><Text numberOfLines={1} style={styles.appName}>{application.name}</Text><Text numberOfLines={1} style={styles.appMeta}>{application.language || 'Application'} · {application.location || 'Location not set'}</Text></View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>) : <View style={styles.stateCard}><Text style={styles.stateTitle}>No applications yet</Text><Text style={styles.stateText}>Add an application to view its status, logs, files, and controls here.</Text><Pressable accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/applications/add`)} style={styles.actionButton}><Text style={styles.actionText}>Add application</Text></Pressable></View>}
    </ScrollView>
  </SafeAreaView>;
}

// Show card placeholders while the application list is loading.
function ApplicationListSkeleton() {
  return <View accessibilityLabel="Loading applications">{[0, 1, 2].map((item) => <View key={item} style={styles.appCard}><View style={[styles.skeleton, styles.skeletonIcon]} /><View style={styles.appCopy}><View style={[styles.skeleton, styles.skeletonName]} /><View style={[styles.skeleton, styles.skeletonMeta]} /></View></View>)}</View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 }, headerCopy: { flex: 1 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 }, title: { color: colors.foreground, fontSize: 20, fontWeight: '700', marginTop: 3 }, addButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' }, addText: { color: colors.accent, fontSize: 24 },
  content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 }, appCard: { minHeight: 74, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, marginBottom: 9, gap: 12 }, appIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' }, appGlyph: { color: colors.accent, fontSize: 16, fontWeight: '700' }, appCopy: { flex: 1, gap: 5 }, appName: { color: colors.foreground, fontSize: 14, fontWeight: '600' }, appMeta: { color: colors.muted, fontSize: 10 }, chevron: { color: colors.muted, fontSize: 24 },
  stateCard: { minHeight: 180, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 }, stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' }, stateText: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' }, actionButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 14, paddingVertical: 10, marginTop: 4 }, actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  skeleton: { backgroundColor: colors.iconSurface, opacity: 0.75, borderRadius: 6 }, skeletonIcon: { width: 42, height: 42, borderRadius: 12 }, skeletonName: { width: '60%', height: 13 }, skeletonMeta: { width: '82%', height: 9 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
