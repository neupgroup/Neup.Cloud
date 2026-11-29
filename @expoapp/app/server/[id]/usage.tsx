import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServers, getServerUsageLogs, type ServerUsageLogs } from '@/services/servers';

const USAGE_RANGES = [
  { label: '1H', minutes: 60 },
  { label: '24H', minutes: 1440 },
  { label: '7D', minutes: 10080 },
  { label: '30D', minutes: 43200 },
];

// Show historical usage charts for one server.
export default function ServerUsageScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [serverName, setServerName] = useState('Server usage');
  const [history, setHistory] = useState<ServerUsageLogs | null>(null);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadHistory = useCallback(async () => {
    if (!session.token || !serverId) return;
    setLoading(true);
    setError('');
    try {
      setHistory(await getServerUsageLogs(session.token, serverId, durationMinutes));
    } catch (cause) {
      setHistory(null);
      setError(cause instanceof Error ? cause.message : 'Unable to load usage history.');
    } finally {
      setLoading(false);
    }
  }, [durationMinutes, serverId, session.token]);

  // Load the server name used in the page title.
  useEffect(() => {
    if (!session.token || !serverId) return;
    getServers(session.token).then((servers) => {
      setServerName(servers.find((server) => server.id === serverId)?.name ?? 'Server usage');
    }).catch(() => setServerName('Server usage'));
  }, [serverId, session.token]);

  // Redirect signed-out users to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Refresh the selected server history when the range or server changes.
  useEffect(() => {
    if (session.token) void loadHistory();
  }, [loadHistory, session.token]);

  // Reload history from the pull-to-refresh gesture.
  const refreshHistory = useCallback(async () => {
    setRefreshing(true);
    await loadHistory();
    setRefreshing(false);
  }, [loadHistory]);

  if (session.loading || !session.authenticated) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  const cpuValues = (history?.cpuHistory ?? []).map((point) => ({ timestamp: point.timestamp, value: point.usage }));
  const ramValues = (history?.ramHistory ?? []).map((point) => ({ timestamp: point.timestamp, value: point.total ? point.used / point.total * 100 : 0 }));
  const networkValues = (history?.networkHistory ?? []).map((point) => ({ timestamp: point.timestamp, value: point.incoming + point.outgoing }));
  const temperatureValues = (history?.temperatureHistory ?? []).flatMap((point) => point.celsius === null ? [] : [{ timestamp: point.timestamp, value: point.celsius }]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: serverName, headerShown: false }} />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
        <View style={styles.headerCopy}><Text style={styles.eyebrow}>SERVER</Text><Text style={styles.title}>{serverName}</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshHistory} tintColor={colors.accent} />}>
        <Text style={styles.heading}>Usage history</Text>
        <Text style={styles.description}>Historical resource readings recorded on this server.</Text>
        <View style={styles.ranges}>{USAGE_RANGES.map((range) => <Pressable key={range.minutes} accessibilityRole="button" accessibilityState={{ selected: durationMinutes === range.minutes }} onPress={() => setDurationMinutes(range.minutes)} style={[styles.rangeButton, durationMinutes === range.minutes && styles.rangeButtonSelected]}><Text style={[styles.rangeText, durationMinutes === range.minutes && styles.rangeTextSelected]}>{range.label}</Text></Pressable>)}</View>
        <HistoryChartCard title="CPU usage" unit="%" values={cpuValues} durationMinutes={durationMinutes} isLoading={loading} error={error} />
        <HistoryChartCard title="RAM usage" unit="%" values={ramValues} durationMinutes={durationMinutes} isLoading={loading} error={error} />
        <HistoryChartCard title="Network transfer" unit="MB / min" values={networkValues} durationMinutes={durationMinutes} isLoading={loading} error={error} />
        <HistoryChartCard title="Temperature" unit="°C" values={temperatureValues} durationMinutes={durationMinutes} isLoading={loading} error={error || (!history?.temperatureSupported && !loading ? 'Temperature sensor data is unavailable.' : '')} />
      </ScrollView>
    </SafeAreaView>
  );
}

// Render recorded metric values as a simple compact bar chart.
function HistoryChartCard({ title, unit, values, durationMinutes, isLoading, error }: { title: string; unit: string; values: { timestamp: number; value: number }[]; durationMinutes: number; isLoading: boolean; error: string }) {
  const points = values.filter((point) => Number.isFinite(point.value));
  const visiblePoints = points.slice(-36);
  const maximum = Math.max(...visiblePoints.map((point) => point.value), 1);
  const startLabel = visiblePoints.length ? formatTime(visiblePoints[0].timestamp) : '';
  const endLabel = visiblePoints.length ? formatTime(visiblePoints[visiblePoints.length - 1].timestamp) : '';
  const latest = visiblePoints[visiblePoints.length - 1];

  return <View style={styles.chartCard}>
    <View style={styles.chartHeading}><Text style={styles.chartTitle}>{title}</Text>{isLoading ? <SkeletonBlock width={54} height={13} /> : <Text style={styles.latestValue}>{latest ? `${latest.value.toFixed(1)} ${unit}` : ''}</Text>}</View>
    {isLoading ? <ChartBarsSkeleton /> : visiblePoints.length > 0 ? <View style={styles.chart}>
      {visiblePoints.map((point, index) => <View key={`${point.timestamp}-${index}`} style={styles.chartColumn}><View style={[styles.chartBar, { height: `${Math.max(5, point.value / maximum * 100)}%` }]} /></View>)}
    </View> : <Text style={styles.emptyHistory}>{error || `No ${title.toLowerCase()} history for this time range.`}</Text>}
    {!isLoading && visiblePoints.length > 0 ? <View style={styles.chartAxis}><Text style={styles.axisText}>{startLabel}</Text><Text style={styles.axisText}>{durationMinutes === 60 ? 'Last hour' : endLabel}</Text></View> : null}
  </View>;
}

// Animate chart-shaped placeholder bars while history is loading.
function ChartBarsSkeleton() {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.timing(progress, { toValue: 1, duration: 1600, useNativeDriver: false }));
    animation.start();
    return () => animation.stop();
  }, [progress]);

  const heights = [28, 46, 36, 63, 44, 72, 52, 38, 58, 32, 67, 48].map((height, index) => {
    const nextHeight = [44, 30, 56, 42, 68, 50, 34, 58, 40, 50, 46, 68][index];
    return progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [height, nextHeight, height] });
  });

  return <View style={styles.chart}>{heights.map((height, index) => <View key={index} style={styles.chartColumn}><Animated.View style={[styles.skeletonBar, { height }]} /></View>)}</View>;
}

// Format a timestamp for the chart axis.
function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Render a neutral placeholder bar.
function SkeletonBlock({ width, height }: { width: number | `${number}%`; height: number }) {
  return <View style={[styles.skeletonBlock, { width, height }]} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 18, fontWeight: '700', marginTop: 3 },
  content: { padding: spacing.lg, paddingBottom: 36 },
  heading: { color: colors.foreground, fontSize: 23, fontWeight: '700', marginTop: 8 },
  description: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 18 },
  ranges: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  rangeButton: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  rangeButtonSelected: { borderColor: colors.accent, backgroundColor: colors.iconSurface },
  rangeText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  rangeTextSelected: { color: colors.accent },
  chartCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15, marginBottom: 12 },
  chartHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chartTitle: { color: colors.foreground, fontSize: 14, fontWeight: '600' },
  latestValue: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  chart: { height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 3, marginTop: 17 },
  chartColumn: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  chartBar: { minHeight: 3, borderRadius: 3, backgroundColor: colors.accent },
  skeletonBar: { width: '100%', borderRadius: 3, backgroundColor: colors.iconSurface, opacity: 0.62 },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  axisText: { color: colors.muted, fontSize: 10 },
  emptyHistory: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 18 },
  skeletonBlock: { backgroundColor: colors.iconSurface, borderRadius: 6, opacity: 0.7 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
