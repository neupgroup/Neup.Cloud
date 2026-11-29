import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getLoggerProjects, type LoggerProject } from '@/services/logger';

// Show logger projects with direct navigation to logs and project credentials.
export default function LoggerScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [projects, setProjects] = useState<LoggerProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load the authenticated account's logger projects.
  const loadProjects = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      setProjects(await getLoggerProjects(session.token));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load logger projects.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load projects when the authenticated session is ready.
  useEffect(() => {
    if (session.token) void loadProjects();
  }, [loadProjects, session.token]);

  // Refresh project names with the pull gesture.
  const refreshLogger = useCallback(() => {
    setRefreshing(true);
    void loadProjects();
  }, [loadProjects]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Logger', headerShown: false }} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={refreshLogger} />}>
      <Text style={styles.eyebrow}>LOGICA PROJECT ACTIVITY</Text>
      <Text style={styles.title}>Logger</Text>
      <Text style={styles.subtitle}>Logger projects and the activity they receive.</Text>
      <Text style={styles.sectionTitle}>Projects <Text style={styles.projectCount}>{projects.length}</Text></Text>
      {loading ? <View style={styles.stateCard}><ActivityIndicator color={colors.accent} /></View> : error ? <StateMessage title="Couldn’t load projects" message={error} onRetry={() => { setLoading(true); void loadProjects(); }} /> : projects.length ? projects.map((project) => <LoggerProjectCard
        key={project.id}
        project={project}
        onOpenLogs={() => router.push(`/logger/${encodeURIComponent(project.id)}`)}
        onOpenInfo={() => router.push(`/logger/${encodeURIComponent(project.id)}/view`)}
      />) : <View style={styles.stateCard}><Text style={styles.stateTitle}>No logger projects</Text><Text style={styles.muted}>Projects created in the web logger will appear here.</Text></View>}
    </ScrollView>
  </SafeAreaView>;
}

// Render one project with separate navigation actions instead of inline logs.
function LoggerProjectCard({ project, onOpenLogs, onOpenInfo }: { project: LoggerProject; onOpenLogs: () => void; onOpenInfo: () => void }) {
  return <View style={styles.projectCard}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open logs for ${project.name}`} onPress={onOpenLogs} style={styles.projectHeader}>
      <View style={styles.projectIcon}><Text style={styles.projectGlyph}>L</Text></View>
      <View style={styles.projectCopy}><Text numberOfLines={1} style={styles.projectName}>{project.name}</Text><Text numberOfLines={1} style={styles.projectId}>{project.id}</Text></View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
    <View style={styles.projectActions}>
      <Pressable accessibilityRole="button" onPress={onOpenLogs} style={styles.projectAction}><Text style={styles.projectActionText}>Open logs</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={onOpenInfo} style={styles.projectAction}><Text style={styles.projectActionText}>Project info and keys</Text></Pressable>
    </View>
  </View>;
}

// Render a retry action when the logger project list cannot be loaded.
function StateMessage({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.muted}>{message}</Text><Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View>;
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
  projectActions: { borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 13, paddingVertical: 10 },
  projectAction: { paddingVertical: 5, paddingHorizontal: 4 },
  projectActionText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  chevron: { color: colors.muted, fontSize: 23, marginLeft: 10 },
  stateCard: { minHeight: 110, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 18, alignItems: 'center', justifyContent: 'center', gap: 8 },
  stateTitle: { color: colors.foreground, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  retry: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8, marginTop: 3 },
  retryText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
