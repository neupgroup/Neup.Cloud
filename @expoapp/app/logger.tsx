import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getLoggerProjectLogs, getLoggerProjects, type LoggerActivity, type LoggerProject } from '@/services/logger';

// Show logger projects and their recent activity from the web logger.
export default function LoggerScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [projects, setProjects] = useState<LoggerProject[]>([]);
  const [logsByProject, setLogsByProject] = useState<Record<string, LoggerActivity[]>>({});
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [loadingProjectId, setLoadingProjectId] = useState<string | null>(null);
  const [projectErrors, setProjectErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load the same logger project list used by the web dashboard.
  const loadProjects = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      setProjects(await getLoggerProjects(session.token));
      setLogsByProject({});
      setProjectErrors({});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load logger projects.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.token]);

  // Load a project's recent activity when its row is opened.
  const openProjectLogs = useCallback(async (projectId: string) => {
    setExpandedProjectId(projectId);
    if (!session.token || logsByProject[projectId] || loadingProjectId === projectId) return;
    setLoadingProjectId(projectId);
    setProjectErrors((current) => ({ ...current, [projectId]: '' }));
    try {
      const result = await getLoggerProjectLogs(session.token, projectId);
      setLogsByProject((current) => ({ ...current, [projectId]: result.activities }));
    } catch (cause) {
      setProjectErrors((current) => ({ ...current, [projectId]: cause instanceof Error ? cause.message : 'Unable to load project logs.' }));
    } finally {
      setLoadingProjectId(null);
    }
  }, [loadingProjectId, logsByProject, session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load logger projects after authentication is ready.
  useEffect(() => {
    if (session.token) void loadProjects();
  }, [loadProjects, session.token]);

  // Refresh project names and clear cached activity for fresh log reads.
  const refreshLogger = useCallback(() => {
    setRefreshing(true);
    void loadProjects();
  }, [loadProjects]);

  // Toggle one project's recent activity open or closed.
  function toggleProject(projectId: string) {
    if (expandedProjectId === projectId) setExpandedProjectId(null);
    else void openProjectLogs(projectId);
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Logger', headerShown: false }} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={refreshLogger} />}>
      <Text style={styles.eyebrow}>LOGICA PROJECT ACTIVITY</Text>
      <Text style={styles.title}>Logger</Text>
      <Text style={styles.subtitle}>Logger projects and the activity they receive.</Text>
      <Text style={styles.sectionTitle}>Projects <Text style={styles.projectCount}>{projects.length}</Text></Text>
      {loading ? <View style={styles.stateCard}><ActivityIndicator color={colors.accent} /></View> : error ? <StateMessage title="Couldn’t load projects" message={error} onRetry={loadProjects} /> : projects.length ? projects.map((project) => <LoggerProjectCard
        key={project.id}
        project={project}
        expanded={expandedProjectId === project.id}
        activities={logsByProject[project.id]}
        loading={loadingProjectId === project.id}
        error={projectErrors[project.id]}
        onPress={() => toggleProject(project.id)}
        onRetry={() => void openProjectLogs(project.id)}
      />) : <View style={styles.stateCard}><Text style={styles.stateTitle}>No logger projects</Text><Text style={styles.muted}>Projects created in the web logger will appear here.</Text></View>}
    </ScrollView>
  </SafeAreaView>;
}

// Render a project and its expandable recent activity list.
function LoggerProjectCard({ project, expanded, activities, loading, error, onPress, onRetry }: { project: LoggerProject; expanded: boolean; activities?: LoggerActivity[]; loading: boolean; error?: string; onPress: () => void; onRetry: () => void }) {
  return <View style={styles.projectCard}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress} style={styles.projectHeader}>
      <View style={styles.projectIcon}><Text style={styles.projectGlyph}>L</Text></View>
      <View style={styles.projectCopy}><Text numberOfLines={1} style={styles.projectName}>{project.name}</Text><Text numberOfLines={1} style={styles.projectId}>{project.id}</Text></View>
      <Text style={styles.chevron}>{expanded ? '⌄' : '›'}</Text>
    </Pressable>
    {expanded ? <View style={styles.logsSection}>
      <View style={styles.logsHeading}><Text style={styles.logsTitle}>Recent logs</Text><Text style={styles.logsCaption}>CREATED {formatDate(project.createdOn)}</Text></View>
      {loading ? <View style={styles.logState}><ActivityIndicator color={colors.accent} /></View> : error ? <StateMessage title="Couldn’t load logs" message={error} onRetry={onRetry} /> : activities?.length ? activities.map((activity) => <LoggerActivityCard key={activity.id} activity={activity} />) : <Text style={styles.noLogs}>No logs recorded for this project.</Text>}
    </View> : null}
  </View>;
}

// Render one logger activity record with formatted JSON data.
function LoggerActivityCard({ activity }: { activity: LoggerActivity }) {
  return <View style={styles.activityCard}>
    <View style={styles.activityHeading}><Text style={styles.activityType}>{activity.type || 'LOG'}</Text><Text style={styles.activityDate}>{formatDate(activity.loggedOn)}</Text></View>
    <Text selectable style={styles.activityData}>{formatData(activity.data)}</Text>
  </View>;
}

// Render a retry action for project or activity loading errors.
function StateMessage({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.muted}>{message}</Text><Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View>;
}

// Serialize a logger data payload for readable display.
function formatData(data: unknown) {
  try { return JSON.stringify(data, null, 2) ?? String(data); }
  catch { return String(data); }
}

// Format a project or activity date for the device locale.
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 32, flexGrow: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 25, fontWeight: '700', marginTop: 5 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  sectionTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', marginTop: 23, marginBottom: 11 },
  projectCount: { color: colors.muted, fontSize: 11, fontWeight: '500' },
  projectCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, marginBottom: 10, overflow: 'hidden' },
  projectHeader: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 11 },
  projectIcon: { width: 39, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.iconSurface, marginRight: 12 },
  projectGlyph: { color: colors.accent, fontSize: 16, fontWeight: '800' },
  projectCopy: { flex: 1 },
  projectName: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  projectId: { color: colors.muted, fontSize: 9, marginTop: 4 },
  chevron: { color: colors.muted, fontSize: 23, marginLeft: 10 },
  logsSection: { borderTopWidth: 1, borderTopColor: colors.border, padding: 12 },
  logsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 9 },
  logsTitle: { color: colors.foreground, fontSize: 11, fontWeight: '700' },
  logsCaption: { color: colors.muted, fontSize: 7, fontWeight: '700', letterSpacing: 0.4 },
  logState: { minHeight: 60, alignItems: 'center', justifyContent: 'center' },
  activityCard: { backgroundColor: colors.background, borderRadius: 10, padding: 10, marginBottom: 8 },
  activityHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 7 },
  activityType: { color: colors.accent, fontSize: 8, fontWeight: '800', textTransform: 'uppercase' },
  activityDate: { color: colors.muted, fontSize: 8 },
  activityData: { color: colors.foreground, fontSize: 9, lineHeight: 14 },
  noLogs: { color: colors.muted, fontSize: 10, paddingVertical: 8 },
  stateCard: { minHeight: 110, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 18, alignItems: 'center', justifyContent: 'center', gap: 8 },
  stateTitle: { color: colors.foreground, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  retry: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8, marginTop: 3 },
  retryText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
