import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getLoggerProjectLogs, type LoggerActivity } from '@/services/logger';

// Show recent log entries received by one logger project.
export default function LoggerProjectLogsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const projectId = Array.isArray(id) ? id[0] : id;
  const [activities, setActivities] = useState<LoggerActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Fetch the latest activity page for this logger project.
  const loadLogs = useCallback(async () => {
    if (!session.token || !projectId) return;
    setError('');
    try {
      const result = await getLoggerProjectLogs(session.token, projectId);
      setActivities(result.activities);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load project logs.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [projectId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load logs once the authenticated session and route parameter are ready.
  useEffect(() => {
    if (session.token && projectId) void loadLogs();
  }, [loadLogs, projectId, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Project logs', headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>LOGICA PROJECT</Text><Text style={styles.title}>Activity logs</Text></View>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/logger/${encodeURIComponent(projectId ?? '')}/view`)} style={styles.infoButton}><Text style={styles.infoButtonText}>Info</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadLogs(); }} />}>
      <Text style={styles.subtitle}>Recent activity received by this project.</Text>
      {loading ? <LogsSkeleton /> : error ? <StateCard title="Couldn’t load logs" message={error} actionLabel="Try again" onAction={() => { setLoading(true); void loadLogs(); }} /> : activities.length ? activities.map((activity) => <ActivityCard key={activity.id} activity={activity} />) : <StateCard title="No logs yet" message="New activity sent to this logger project will appear here." />}
    </ScrollView>
  </SafeAreaView>;
}

// Render stable log-card placeholders while activity is being fetched.
function LogsSkeleton() {
  return <View accessibilityLabel="Loading project logs">{[0, 1, 2, 3].map((item) => <View key={item} style={styles.logSkeletonCard}><View style={styles.skeletonRow}><View style={[styles.skeleton, styles.skeletonBadge]} /><View style={[styles.skeleton, styles.skeletonDate]} /></View><View style={[styles.skeleton, styles.skeletonLine]} /><View style={[styles.skeleton, styles.skeletonLineShort]} /><View style={[styles.skeleton, styles.skeletonLine]} /></View>)}</View>;
}

// Display one project activity record and its structured payload.
function ActivityCard({ activity }: { activity: LoggerActivity }) {
  return <View style={styles.logCard}>
    <View style={styles.logHeading}><Text style={styles.logType}>{activity.type || 'LOG'}</Text><Text style={styles.logDate}>{formatDate(activity.loggedOn)}</Text></View>
    <Text selectable style={styles.logData}>{formatData(activity.data)}</Text>
  </View>;
}

// Show a loading failure or empty state with an optional retry action.
function StateCard({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel?: string; onAction?: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateMessage}>{message}</Text>{actionLabel && onAction ? <Pressable accessibilityRole="button" onPress={onAction} style={styles.actionButton}><Text style={styles.actionText}>{actionLabel}</Text></Pressable> : null}</View>;
}

// Serialize any JSON activity payload for readable, selectable display.
function formatData(data: unknown) {
  try { return JSON.stringify(data, null, 2) ?? String(data); } catch { return String(data); }
}

// Format activity timestamps using the device locale.
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: colors.foreground, fontSize: 19, fontWeight: '700', marginTop: 3 },
  infoButton: { borderRadius: 9, backgroundColor: colors.iconSurface, paddingHorizontal: 12, paddingVertical: 8 },
  infoButtonText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  content: { padding: spacing.lg, paddingBottom: 34, flexGrow: 1 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 16 },
  logCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 10 },
  logHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10 },
  logType: { color: colors.accent, fontSize: 9, fontWeight: '800', textTransform: 'uppercase' },
  logDate: { color: colors.muted, fontSize: 9, flexShrink: 1, textAlign: 'right' },
  logData: { color: colors.foreground, fontSize: 10, lineHeight: 16, fontFamily: 'monospace' },
  logSkeletonCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 10, gap: 9 },
  skeletonRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  skeleton: { backgroundColor: colors.iconSurface, borderRadius: 5, opacity: 0.85 },
  skeletonBadge: { width: 48, height: 10 },
  skeletonDate: { width: '42%', height: 10 },
  skeletonLine: { width: '100%', height: 9 },
  skeletonLineShort: { width: '67%', height: 9 },
  stateCard: { minHeight: 150, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 },
  stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  stateMessage: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  actionButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9, marginTop: 3 },
  actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
