import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getLoggerProjectDetails, type LoggerProjectDetails } from '@/services/logger';

// Show project identifiers, ingest key, and logger ingestion settings.
export default function LoggerProjectInfoScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const projectId = Array.isArray(id) ? id[0] : id;
  const [project, setProject] = useState<LoggerProjectDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Fetch credentials and configuration for the selected project.
  const loadProject = useCallback(async () => {
    if (!session.token || !projectId) return;
    setError('');
    try {
      setProject(await getLoggerProjectDetails(session.token, projectId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load project information.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [projectId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load project details after authentication and route parameters are ready.
  useEffect(() => {
    if (session.token && projectId) void loadProject();
  }, [loadProject, projectId, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Project information', headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>LOGICA PROJECT</Text><Text style={styles.title}>Project information</Text></View>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/logger/${encodeURIComponent(projectId ?? '')}`)} style={styles.infoButton}><Text style={styles.infoButtonText}>Logs</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadProject(); }} />}>
      {loading ? <ProjectInfoSkeleton /> : error ? <View style={styles.stateCard}><Text style={styles.stateTitle}>Couldn’t load project information</Text><Text style={styles.stateMessage}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void loadProject(); }} style={styles.actionButton}><Text style={styles.actionText}>Try again</Text></Pressable></View> : project ? <>
        <View style={styles.projectCard}><View style={styles.projectIcon}><Text style={styles.projectGlyph}>L</Text></View><Text style={styles.projectName}>{project.name}</Text><Text style={styles.projectCreated}>Created {formatDate(project.createdOn)}</Text></View>
        <Text style={styles.sectionTitle}>Project keys</Text>
        <InfoCard label="Project ID" value={project.id} selectable />
        <InfoCard label="Ingest key" value={project.ingestKey} selectable sensitive />
        <Text style={styles.keyHint}>Keep the ingest key private. Use it only in trusted server-side applications.</Text>
        <Text style={styles.sectionTitle}>Ingestion settings</Text>
        <InfoCard label="Allowed error domains" value={project.allowedErrorDomains.length ? project.allowedErrorDomains.join('\n') : 'No domains configured'} />
        <InfoCard label="Localhost errors" value={project.allowLocalhostErrors ? 'Allowed' : 'Blocked'} />
        <InfoCard label="Requests without an origin" value={project.allowWithoutOrigin ? 'Allowed' : 'Blocked'} />
        <InfoCard label="Error limit per minute" value={String(project.errorsPerMinute)} />
        <InfoCard label="Error limit per 10 minutes" value={String(project.errorsPerTenMinutes)} />
      </> : null}
    </ScrollView>
  </SafeAreaView>;
}

// Render the project card and settings placeholders during the initial request.
function ProjectInfoSkeleton() {
  return <View accessibilityLabel="Loading project information">
    <View style={styles.projectSkeleton}><View style={[styles.skeleton, styles.skeletonIcon]} /><View style={[styles.skeleton, styles.skeletonName]} /><View style={[styles.skeleton, styles.skeletonDate]} /></View>
    <View style={[styles.skeleton, styles.skeletonSection]} />
    {[0, 1, 2, 3, 4, 5, 6].map((item) => <View key={item} style={styles.infoSkeleton}><View style={[styles.skeleton, styles.skeletonLabel]} /><View style={[styles.skeleton, styles.skeletonValue]} /></View>)}
  </View>;
}

// Display one project setting in a consistent information card.
function InfoCard({ label, value, selectable = false, sensitive = false }: { label: string; value: string; selectable?: boolean; sensitive?: boolean }) {
  return <View style={styles.infoCard}><Text style={styles.infoLabel}>{label}{sensitive ? ' · PRIVATE' : ''}</Text><Text selectable={selectable} style={[styles.infoValue, selectable && styles.mono]}>{value}</Text></View>;
}

// Format project timestamps for the current device locale.
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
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
  projectCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 17, marginBottom: 22 },
  projectIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.iconSurface, marginBottom: 13 },
  projectGlyph: { color: colors.accent, fontSize: 18, fontWeight: '800' },
  projectName: { color: colors.foreground, fontSize: 18, fontWeight: '700' },
  projectCreated: { color: colors.muted, fontSize: 10, marginTop: 5 },
  sectionTitle: { color: colors.foreground, fontSize: 14, fontWeight: '700', marginBottom: 9, marginTop: 5 },
  infoCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 13, marginBottom: 8 },
  infoLabel: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 7 },
  infoValue: { color: colors.foreground, fontSize: 12, lineHeight: 18 },
  mono: { fontFamily: 'monospace' },
  keyHint: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: -1, marginBottom: 16 },
  projectSkeleton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 17, marginBottom: 22, gap: 10 },
  skeleton: { backgroundColor: colors.iconSurface, borderRadius: 5, opacity: 0.85 },
  skeletonIcon: { width: 42, height: 42, borderRadius: 13 },
  skeletonName: { width: '62%', height: 17 },
  skeletonDate: { width: '40%', height: 10 },
  skeletonSection: { width: '38%', height: 14, marginBottom: 10, marginTop: 5 },
  infoSkeleton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 13, marginBottom: 8, gap: 9 },
  skeletonLabel: { width: '35%', height: 9 },
  skeletonValue: { width: '76%', height: 13 },
  stateCard: { minHeight: 150, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 },
  stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  stateMessage: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  actionButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9, marginTop: 3 },
  actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
