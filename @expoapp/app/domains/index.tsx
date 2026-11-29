import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getManagedDomains, type ManagedDomain } from '@/services/domains';

// List managed domains and provide a route to domain search.
export default function DomainsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [domains, setDomains] = useState<ManagedDomain[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load the account's managed domains.
  const loadDomains = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      setDomains(await getManagedDomains(session.token));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load domains.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch domains when the signed-in session is ready.
  useEffect(() => {
    if (session.token) void loadDomains();
  }, [loadDomains, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Domains', headerShown: false }} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadDomains(); }} />}>
      <Text style={styles.eyebrow}>DOMAIN MANAGEMENT</Text>
      <Text style={styles.title}>Domains</Text>
      <Text style={styles.subtitle}>Manage connected domains and check domain name availability.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/domains/search')} style={styles.searchCard}>
        <View style={styles.searchIcon}><Text style={styles.searchGlyph}>⌕</Text></View><View style={styles.searchCopy}><Text style={styles.searchTitle}>Search domains</Text><Text style={styles.searchSubtitle}>Check available names and extensions.</Text></View><Text style={styles.chevron}>›</Text>
      </Pressable>
      <Text style={styles.sectionTitle}>Connected domains <Text style={styles.count}>{domains.length}</Text></Text>
      {loading ? <DomainListSkeleton /> : error ? <StateCard title="Couldn’t load domains" message={error} actionLabel="Try again" onAction={() => { setLoading(true); void loadDomains(); }} /> : domains.length ? domains.map((domain) => <DomainCard key={domain.id} domain={domain} onPress={() => router.push(`/domains/${encodeURIComponent(domain.id)}`)} />) : <StateCard title="No domains connected" message="Domains connected to your account will appear here." />}
    </ScrollView>
  </SafeAreaView>;
}

// Render domain-card placeholders while the domain list is loading.
function DomainListSkeleton() {
  return <View accessibilityLabel="Loading domains">{[0, 1, 2].map((item) => <View key={item} style={styles.domainSkeleton}><View style={styles.skeletonCopy}><View style={[styles.skeleton, styles.skeletonName]} /><View style={[styles.skeleton, styles.skeletonDate]} /></View><View style={[styles.skeleton, styles.skeletonStatus]} /></View>)}</View>;
}

// Show a managed domain's name, status, and added date.
function DomainCard({ domain, onPress }: { domain: ManagedDomain; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`View ${domain.name}`} onPress={onPress} style={styles.domainCard}>
    <View style={styles.domainCopy}><Text numberOfLines={1} style={styles.domainName}>{domain.name}</Text><Text style={styles.domainDate}>Added {formatDate(domain.addedAt)}</Text></View>
    <View style={[styles.statusPill, statusStyle(domain.status)]}><Text style={[styles.statusText, statusTextStyle(domain.status)]}>{domain.status}</Text></View><Text style={styles.chevron}>›</Text>
  </Pressable>;
}

// Render an empty or failed state with an optional retry action.
function StateCard({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel?: string; onAction?: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateMessage}>{message}</Text>{actionLabel && onAction ? <Pressable accessibilityRole="button" onPress={onAction} style={styles.actionButton}><Text style={styles.actionText}>{actionLabel}</Text></Pressable> : null}</View>;
}

// Format the domain status badge colors.
function statusStyle(status: ManagedDomain['status']) {
  if (status === 'active') return styles.activePill;
  if (status === 'error') return styles.errorPill;
  return styles.pendingPill;
}

// Format the domain status text colors.
function statusTextStyle(status: ManagedDomain['status']) {
  if (status === 'active') return styles.activeText;
  if (status === 'error') return styles.errorText;
  return styles.pendingText;
}

// Format an ISO date for the device locale.
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 26, fontWeight: '700', marginTop: 5 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 18 },
  searchCard: { minHeight: 72, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, marginBottom: 22 },
  searchIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  searchGlyph: { color: colors.accent, fontSize: 26, marginTop: -5 },
  searchCopy: { flex: 1 },
  searchTitle: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  searchSubtitle: { color: colors.muted, fontSize: 10, marginTop: 4 },
  sectionTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', marginBottom: 11 },
  count: { color: colors.muted, fontSize: 11, fontWeight: '500' },
  domainCard: { minHeight: 74, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 12, marginBottom: 9 },
  domainCopy: { flex: 1, minWidth: 0 },
  domainName: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  domainDate: { color: colors.muted, fontSize: 9, marginTop: 5 },
  statusPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, marginLeft: 8 },
  activePill: { backgroundColor: '#173a2c' },
  pendingPill: { backgroundColor: '#3a321b' },
  errorPill: { backgroundColor: '#3a2528' },
  statusText: { fontSize: 8, fontWeight: '700', textTransform: 'capitalize' },
  activeText: { color: '#7ce0a8' },
  pendingText: { color: '#f0d47a' },
  errorText: { color: '#ff8b8b' },
  chevron: { color: colors.muted, fontSize: 24, marginLeft: 8 },
  domainSkeleton: { minHeight: 74, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, paddingHorizontal: 13, marginBottom: 9 },
  skeletonCopy: { flex: 1, gap: 8 },
  skeleton: { backgroundColor: colors.iconSurface, borderRadius: 5, opacity: 0.85 },
  skeletonName: { width: '58%', height: 13 },
  skeletonDate: { width: '38%', height: 9 },
  skeletonStatus: { width: 52, height: 20, borderRadius: 8 },
  stateCard: { minHeight: 140, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 },
  stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  stateMessage: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  actionButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9, marginTop: 3 },
  actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
