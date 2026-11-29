import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { cloneServerApplicationRepository, controlServerApplication, getServerApplication, getServerApplicationLog, getServerApplicationStatus, type ServerApplication, type ServerApplicationLog, type ServerApplicationStatus } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Show one application's process status, controls, logs, files, and repository action.
export default function ServerApplicationScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const params = useLocalSearchParams<{ id: string; applicationId: string }>();
  const serverId = Array.isArray(params.id) ? params.id[0] : params.id;
  const applicationId = Array.isArray(params.applicationId) ? params.applicationId[0] : params.applicationId;
  const [application, setApplication] = useState<ServerApplication | null>(null);
  const [status, setStatus] = useState<ServerApplicationStatus | null>(null);
  const [logs, setLogs] = useState<Record<string, ServerApplicationLog>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // Fetch application metadata and its current runtime state.
  const loadApplication = useCallback(async () => {
    if (!session.token || !serverId || !applicationId) return;
    setError('');
    try {
      const [details, liveStatus] = await Promise.all([
        getServerApplication(session.token, serverId, applicationId),
        getServerApplicationStatus(session.token, serverId, applicationId),
      ]);
      setApplication(details);
      setStatus(liveStatus);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load application details.');
    } finally {
      setLoading(false);
    }
  }, [applicationId, serverId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load application details when the authenticated route becomes available.
  useEffect(() => {
    if (session.token) void loadApplication();
  }, [loadApplication, session.token]);

  // Run an application lifecycle action and then refresh its current status.
  async function runLifecycleAction(action: 'start' | 'stop') {
    if (!session.token) return;
    setBusy(action);
    setError('');
    try {
      await controlServerApplication(session.token, serverId, applicationId, action);
      await loadApplication();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to ${action} this application.`);
    } finally {
      setBusy('');
    }
  }

  // Load a selected stdout or stderr log and display its latest lines.
  async function loadLog(kind: 'terminal' | 'error') {
    if (!session.token) return;
    setBusy(kind);
    setError('');
    try {
      const result = await getServerApplicationLog(session.token, serverId, applicationId, kind);
      setLogs((current) => ({ ...current, [kind]: result }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to load the ${kind} log.`);
    } finally {
      setBusy('');
    }
  }

  // Clone the repository configured for this application.
  async function cloneRepository() {
    if (!session.token) return;
    setBusy('clone');
    setError('');
    try {
      const result = await cloneServerApplicationRepository(session.token, serverId, applicationId);
      Alert.alert('Clone started', result.output || 'The repository clone command was submitted.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to clone the repository.');
    } finally {
      setBusy('');
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  const folderPath = application?.location || '/';

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: application?.name || 'Application', headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>APPLICATION</Text><Text numberOfLines={1} style={styles.title}>{application?.name || 'Details'}</Text></View>
      <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void loadApplication(); }} style={styles.refreshButton}><Text style={styles.refreshText}>↻</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {loading ? <ApplicationDetailSkeleton /> : error && !application ? <StateCard title="Couldn’t load application" message={error} actionLabel="Try again" onAction={() => { setLoading(true); void loadApplication(); }} /> : application ? <>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.statusCard}>
          <View style={styles.statusHeading}><View style={[styles.statusDot, status?.processStatus === 'running' ? styles.onlineDot : styles.offlineDot]} /><Text style={styles.statusText}>{formatStatus(status?.processStatus)}</Text><Text style={styles.checkedAt}>{status?.lastChecked ? `Updated ${new Date(status.lastChecked).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}</Text></View>
          <Text style={styles.appSubtitle}>{application.language || 'Application'}{application.repository ? ` · ${application.repository}` : ''}</Text>
          <View style={styles.metricsRow}><Metric label="UPTIME" value={status?.uptime || '—'} /><Metric label="CPU" value={status?.metrics.cpu || '—'} /><Metric label="MEMORY" value={status?.metrics.memory || '—'} /></View>
          {status?.details ? <Text style={styles.detailText}>{status.details}</Text> : null}
          <View style={styles.buttonRow}>
            <ActionButton label="Start" busy={busy === 'start'} disabled={busy !== '' || status?.processStatus === 'running'} onPress={() => void runLifecycleAction('start')} primary />
            <ActionButton label="Stop" busy={busy === 'stop'} disabled={busy !== '' || status?.processStatus !== 'running'} onPress={() => void runLifecycleAction('stop')} />
          </View>
        </View>

        <SectionTitle title="Application files" />
        <View style={styles.infoCard}><Text numberOfLines={2} style={styles.path}>{folderPath}</Text><Pressable accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/files?path=${encodeURIComponent(folderPath)}`)} style={styles.fullButton}><Text style={styles.fullButtonText}>Open application files</Text><Text style={styles.chevron}>›</Text></Pressable></View>

        <SectionTitle title="Logs" />
        <LogPanel title="Error log" kind="error" log={logs.error} loading={busy === 'error'} onOpen={() => void loadLog('error')} />
        <LogPanel title="Terminal log" kind="terminal" log={logs.terminal} loading={busy === 'terminal'} onOpen={() => void loadLog('terminal')} />

        <SectionTitle title="Repository" />
        <View style={styles.infoCard}><Text style={styles.path}>{application.repository || 'No repository configured'}</Text><ActionButton label="Clone repository" busy={busy === 'clone'} disabled={busy !== '' || !application.repository} onPress={() => void cloneRepository()} primary /></View>
      </> : null}
    </ScrollView>
  </SafeAreaView>;
}

// Display a compact application detail placeholder during initial loading.
function ApplicationDetailSkeleton() {
  return <View accessibilityLabel="Loading application details"><View style={[styles.skeletonBlock, { height: 190 }]} /><View style={[styles.skeletonBlock, { height: 90, marginTop: 14 }]} /><View style={[styles.skeletonBlock, { height: 130, marginTop: 14 }]} /></View>;
}

// Show one application runtime metric.
function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}><Text style={styles.metricLabel}>{label}</Text><Text numberOfLines={1} style={styles.metricValue}>{value}</Text></View>;
}

// Render a titled section label.
function SectionTitle({ title }: { title: string }) {
  return <Text style={styles.sectionTitle}>{title}</Text>;
}

// Render one start or stop action button.
function ActionButton({ label, busy, disabled, onPress, primary = false }: { label: string; busy: boolean; disabled: boolean; onPress: () => void; primary?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.actionButton, primary && styles.primaryAction, disabled && styles.disabledAction]}>{busy ? <ActivityIndicator size="small" color={primary ? '#07111f' : colors.accent} /> : <Text style={[styles.actionText, primary && styles.primaryActionText]}>{label}</Text>}</Pressable>;
}

// Expand and show the latest lines from an application log.
function LogPanel({ title, kind, log, loading, onOpen }: { title: string; kind: string; log?: ServerApplicationLog; loading: boolean; onOpen: () => void }) {
  return <View style={styles.logCard}><View style={styles.logHeader}><Text style={styles.logTitle}>{title}</Text><Pressable accessibilityRole="button" onPress={onOpen} style={styles.logButton}>{loading ? <ActivityIndicator size="small" color={colors.accent} /> : <Text style={styles.logButtonText}>{log ? 'Refresh' : 'View'}</Text>}</Pressable></View>{log ? <Text selectable style={styles.logOutput}>{log.output || `No ${kind} output available.`}</Text> : <Text style={styles.logPlaceholder}>Tap View to load the latest 200 lines.</Text>}</View>;
}

// Render a recoverable load error card.
function StateCard({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel: string; onAction: () => void }) {
  return <View style={styles.emptyCard}><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.muted}>{message}</Text><Pressable onPress={onAction} style={styles.actionButton}><Text style={styles.actionText}>{actionLabel}</Text></Pressable></View>;
}

// Convert runtime status values to human-readable labels.
function formatStatus(value?: string) {
  return value ? value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Status unavailable';
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 }, backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 }, headerCopy: { flex: 1 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 }, title: { color: colors.foreground, fontSize: 19, fontWeight: '700', marginTop: 3 }, refreshButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, refreshText: { color: colors.accent, fontSize: 23 }, content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 },
  statusCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16 }, statusHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, statusDot: { width: 9, height: 9, borderRadius: 5 }, onlineDot: { backgroundColor: '#37c978' }, offlineDot: { backgroundColor: '#8b9099' }, statusText: { color: colors.foreground, fontSize: 15, fontWeight: '700' }, checkedAt: { color: colors.muted, fontSize: 9, marginLeft: 'auto' }, appSubtitle: { color: colors.muted, fontSize: 10, marginTop: 8 }, metricsRow: { flexDirection: 'row', marginTop: 20, gap: 8 }, metric: { flex: 1, minWidth: 0, backgroundColor: colors.background, borderRadius: 10, padding: 10 }, metricLabel: { color: colors.muted, fontSize: 8, letterSpacing: 0.8, fontWeight: '700' }, metricValue: { color: colors.foreground, fontSize: 12, fontWeight: '600', marginTop: 6 }, detailText: { color: colors.muted, fontSize: 10, marginTop: 12 }, buttonRow: { flexDirection: 'row', gap: 9, marginTop: 16 },
  sectionTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', marginTop: 23, marginBottom: 10 }, infoCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 13, gap: 11 }, path: { color: colors.muted, fontSize: 10, lineHeight: 16 }, fullButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: 9, paddingHorizontal: 11 }, fullButtonText: { color: colors.foreground, fontSize: 11, fontWeight: '600', flex: 1 }, chevron: { color: colors.muted, fontSize: 21 }, actionButton: { minHeight: 40, flex: 1, borderRadius: 9, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 9 }, primaryAction: { backgroundColor: colors.accent }, disabledAction: { opacity: 0.45 }, actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' }, primaryActionText: { color: '#07111f' },
  logCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 12, marginBottom: 9 }, logHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, logTitle: { color: colors.foreground, fontSize: 12, fontWeight: '600' }, logButton: { minWidth: 48, minHeight: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.iconSurface, borderRadius: 7, paddingHorizontal: 9 }, logButtonText: { color: colors.accent, fontSize: 10, fontWeight: '700' }, logPlaceholder: { color: colors.muted, fontSize: 10, marginTop: 10 }, logOutput: { color: colors.foreground, fontSize: 9, lineHeight: 14, marginTop: 11, fontFamily: 'monospace' }, error: { color: '#ff8585', fontSize: 11, lineHeight: 16, marginBottom: 10 }, skeletonBlock: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15 }, emptyCard: { minHeight: 180, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 10 }, emptyTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700' }, muted: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
