import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { getActiveServers, getServerConnectionStatus, type Server } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Show active servers and their current SSH reachability.
export default function ServersScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [connectivity, setConnectivity] = useState<Record<string, boolean>>({});
  const [checkingConnectivity, setCheckingConnectivity] = useState<Record<string, boolean>>({});

  // Load the server list, then update status dots as connectivity checks return.
  const loadServers = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      const activeServers = await getActiveServers(session.token);
      setServers(activeServers);
      setConnectivity({});
      setCheckingConnectivity(Object.fromEntries(activeServers.map((server) => [server.id, true])));
      void Promise.all(activeServers.map(async (server) => {
        try {
          const status = await getServerConnectionStatus(session.token as string, server.id);
          setConnectivity((current) => ({ ...current, [server.id]: status.online }));
        } catch {
          setConnectivity((current) => ({ ...current, [server.id]: false }));
        } finally {
          setCheckingConnectivity((current) => ({ ...current, [server.id]: false }));
        }
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load servers.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.token]);

  // Redirect signed-out users to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch active servers when the authenticated session is ready.
  useEffect(() => {
    if (session.token) void loadServers();
  }, [loadServers, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Servers', headerShown: false }} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadServers(); }} />}>
      <Text style={styles.eyebrow}>NEUP CLOUD</Text>
      <Text style={styles.title}>Servers</Text>
      <Text style={styles.subtitle}>Your active servers and their connection status.</Text>
      <Text style={styles.sectionTitle}>Active servers <Text style={styles.count}>{servers.length}</Text></Text>
      {loading ? <ServerListSkeleton /> : error ? <StateCard title="Couldn’t load servers" message={error} actionLabel="Try again" onAction={() => { setLoading(true); void loadServers(); }} /> : servers.length ? servers.map((server) => <ServerCard key={server.id} server={server} isOnline={connectivity[server.id] === true} isChecking={checkingConnectivity[server.id] === true} onPress={() => router.push(`/server/${encodeURIComponent(server.id)}`)} />) : <StateCard title="No active servers" message="Active servers available to your account will appear here." />}
    </ScrollView>
  </SafeAreaView>;
}

// Render card-shaped placeholders while the server list is loading.
function ServerListSkeleton() {
  return <View accessibilityLabel="Loading servers">{[0, 1, 2].map((item) => <View key={item} style={styles.skeletonCard}>
    <View style={[styles.skeleton, styles.skeletonInitial]} /><View style={styles.skeletonCopy}><View style={[styles.skeleton, styles.skeletonName]} /><View style={[styles.skeleton, styles.skeletonIp]} /></View><View style={[styles.skeleton, styles.skeletonArrow]} />
  </View>)}</View>;
}

// Show the initial, connection indicator, and address for one server.
function ServerCard({ server, isOnline, isChecking, onPress }: { server: Server; isOnline: boolean; isChecking: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Manage ${server.name}`} onPress={onPress} style={styles.serverCard}>
    <View style={styles.initial}><Text style={styles.initialText}>{server.name.trim().charAt(0).toUpperCase() || 'S'}</Text></View>
    <View style={styles.serverCopy}><View style={styles.serverHeading}><ServerStatusDot isOnline={isOnline} isChecking={isChecking} /><Text numberOfLines={1} style={styles.serverName}>{server.name}</Text></View><Text style={styles.ip}>{server.publicIp}</Text></View>
    <Text accessibilityElementsHidden style={styles.chevron}>›</Text>
  </Pressable>;
}

// Animate the pending status dot between grey and white until reachability returns.
function ServerStatusDot({ isOnline, isChecking }: { isOnline: boolean; isChecking: boolean }) {
  const animation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isChecking) {
      animation.stopAnimation();
      animation.setValue(0);
      return;
    }

    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(animation, { toValue: 1, duration: 700, useNativeDriver: false }),
      Animated.timing(animation, { toValue: 0, duration: 700, useNativeDriver: false }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [animation, isChecking]);

  const animatedColor = animation.interpolate({ inputRange: [0, 1], outputRange: ['#8b9099', '#ffffff'] });
  const accessibilityLabel = isChecking ? 'Checking server status' : isOnline ? 'Server reachable' : 'Server not connected';
  return <Animated.View accessibilityLabel={accessibilityLabel} style={[styles.statusDot, isChecking ? { backgroundColor: animatedColor } : isOnline ? styles.statusDotOnline : undefined]} />;
}

// Show a load failure or empty state and allow retrying failed requests.
function StateCard({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel?: string; onAction?: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateMessage}>{message}</Text>{actionLabel && onAction ? <Pressable accessibilityRole="button" onPress={onAction} style={styles.actionButton}><Text style={styles.actionText}>{actionLabel}</Text></Pressable> : null}</View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 26, fontWeight: '700', marginTop: 5 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 20 },
  sectionTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', marginBottom: 11 },
  count: { color: colors.muted, fontSize: 11, fontWeight: '500' },
  serverCard: { minHeight: 74, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 12, marginBottom: 9 },
  initial: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  initialText: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  serverCopy: { flex: 1, minWidth: 0, gap: 5 },
  serverHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#8b9099' },
  statusDotOnline: { backgroundColor: '#37c978' },
  serverName: { flex: 1, color: colors.foreground, fontWeight: '600', fontSize: 14 },
  ip: { color: colors.muted, fontSize: 10 },
  chevron: { color: colors.muted, fontSize: 27, lineHeight: 30, marginLeft: 9 },
  skeletonCard: { width: '100%', minHeight: 74, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', marginBottom: 9 },
  skeleton: { backgroundColor: colors.iconSurface, borderRadius: 6, opacity: 0.85 },
  skeletonInitial: { width: 40, height: 40, borderRadius: 12, marginRight: 12 },
  skeletonCopy: { flex: 1, gap: 8 },
  skeletonName: { width: '58%', height: 14 },
  skeletonIp: { width: '38%', height: 10 },
  skeletonArrow: { width: 9, height: 19, marginLeft: 10 },
  stateCard: { minHeight: 140, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 },
  stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  stateMessage: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  actionButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9, marginTop: 3 },
  actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
