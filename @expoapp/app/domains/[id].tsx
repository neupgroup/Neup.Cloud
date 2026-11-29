import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getManagedDomain, type DomainDetails } from '@/services/domains';

// Show verification, DNS records, and nameservers for one managed domain.
export default function DomainDetailsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const domainId = Array.isArray(id) ? id[0] : id;
  const [details, setDetails] = useState<DomainDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load domain metadata alongside its DNS records and nameservers.
  const loadDomain = useCallback(async () => {
    if (!session.token || !domainId) return;
    setError('');
    try {
      setDetails(await getManagedDomain(session.token, domainId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load domain details.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [domainId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch domain details when the authenticated session is ready.
  useEffect(() => {
    if (session.token && domainId) void loadDomain();
  }, [domainId, loadDomain, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: details?.domain.name ?? 'Domain', headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>DOMAIN DETAILS</Text>{details ? <Text numberOfLines={1} style={styles.title}>{details.domain.name}</Text> : <View style={[styles.skeleton, styles.titleSkeleton]} />}</View>
      <Pressable accessibilityRole="button" onPress={() => { setRefreshing(true); void loadDomain(); }} style={styles.refreshButton}><Text style={styles.refreshText}>Refresh</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadDomain(); }} />}>
      {loading ? <DomainDetailsSkeleton /> : error ? <StateCard title="Couldn’t load domain" message={error} actionLabel="Try again" onAction={() => { setLoading(true); void loadDomain(); }} /> : details ? <>
        <View style={styles.overviewCard}>
          <View style={styles.overviewTop}><View style={styles.domainIcon}><Text style={styles.domainGlyph}>◎</Text></View><View style={styles.overviewCopy}><Text style={styles.domainName}>{details.domain.name}</Text><Text style={styles.addedDate}>Added {formatDate(details.domain.addedAt)}</Text></View></View>
          <View style={styles.overviewStats}><StatusValue label="Status" value={details.domain.status} /><StatusValue label="Verification" value={details.domain.verified ? 'Verified' : 'Pending'} /></View>
        </View>
        {!details.domain.verified && details.domain.verificationCode ? <View style={styles.verificationCard}><Text style={styles.sectionTitle}>Verify ownership</Text><Text style={styles.description}>Add this TXT value to your domain’s DNS records.</Text><Text selectable style={styles.verificationValue}>neup.verify.{details.domain.verificationCode}</Text><Text style={styles.hint}>DNS changes may take some time to become visible.</Text></View> : null}
        <Text style={styles.sectionTitle}>Nameservers</Text>
        <View style={styles.dataCard}>{details.nameservers.length ? details.nameservers.map((nameserver) => <Text key={nameserver} selectable style={styles.dataLine}>{nameserver}</Text>) : <Text style={styles.emptyText}>No nameservers found.</Text>}</View>
        <Text style={styles.sectionTitle}>DNS records</Text>
        {details.dnsRecords.length ? details.dnsRecords.map((record, index) => <View key={record.id || `${record.type}-${record.name}-${index}`} style={styles.recordCard}>
          <View style={styles.recordHeading}><Text style={styles.recordType}>{record.type}</Text><Text style={styles.recordTtl}>TTL {record.ttl}</Text></View>
          <Text selectable style={styles.recordName}>{record.name}</Text><Text selectable style={styles.recordValue}>{record.value}</Text>
        </View>) : <View style={styles.dataCard}><Text style={styles.emptyText}>No DNS records found for this domain.</Text></View>}
      </> : null}
    </ScrollView>
  </SafeAreaView>;
}

// Display a domain summary metric and value.
function StatusValue({ label, value }: { label: string; value: string }) {
  return <View style={styles.statItem}><Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue}>{value}</Text></View>;
}

// Render layout-matched placeholders while domain data loads.
function DomainDetailsSkeleton() {
  return <View accessibilityLabel="Loading domain details">
    <View style={styles.overviewSkeleton}><View style={styles.overviewTop}><View style={[styles.skeleton, styles.iconSkeleton]} /><View style={styles.skeletonCopy}><View style={[styles.skeleton, styles.nameSkeleton]} /><View style={[styles.skeleton, styles.dateSkeleton]} /></View></View><View style={styles.skeletonDivider} /><View style={styles.skeletonStats}><View style={[styles.skeleton, styles.statSkeleton]} /><View style={[styles.skeleton, styles.statSkeleton]} /></View></View>
    <View style={[styles.skeleton, styles.sectionSkeleton]} /><View style={styles.verificationSkeleton}><View style={[styles.skeleton, styles.lineSkeleton]} /><View style={[styles.skeleton, styles.longLineSkeleton]} /></View>
    <View style={[styles.skeleton, styles.sectionSkeleton]} />{[0, 1, 2].map((item) => <View key={item} style={styles.recordSkeleton}><View style={[styles.skeleton, styles.lineSkeleton]} /><View style={[styles.skeleton, styles.longLineSkeleton]} /></View>)}
  </View>;
}

// Render errors with a retry action.
function StateCard({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel: string; onAction: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.description}>{message}</Text><Pressable accessibilityRole="button" onPress={onAction} style={styles.actionButton}><Text style={styles.actionText}>{actionLabel}</Text></Pressable></View>;
}

// Format an ISO timestamp for the device locale.
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: colors.foreground, fontSize: 16, fontWeight: '700', marginTop: 3 },
  titleSkeleton: { width: '70%', height: 17, marginTop: 6 },
  refreshButton: { borderRadius: 9, backgroundColor: colors.iconSurface, paddingHorizontal: 11, paddingVertical: 8 },
  refreshText: { color: colors.accent, fontSize: 10, fontWeight: '700' },
  content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 },
  overviewCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, marginBottom: 17 },
  overviewTop: { flexDirection: 'row', alignItems: 'center' },
  domainIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  domainGlyph: { color: colors.accent, fontSize: 22 },
  overviewCopy: { flex: 1 },
  domainName: { color: colors.foreground, fontSize: 16, fontWeight: '700' },
  addedDate: { color: colors.muted, fontSize: 10, marginTop: 5 },
  overviewStats: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 15, paddingTop: 13, flexDirection: 'row' },
  statItem: { flex: 1 },
  statLabel: { color: colors.muted, fontSize: 9 },
  statValue: { color: colors.foreground, fontSize: 12, fontWeight: '700', textTransform: 'capitalize', marginTop: 4 },
  verificationCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15, marginBottom: 17 },
  sectionTitle: { color: colors.foreground, fontSize: 14, fontWeight: '700', marginTop: 5, marginBottom: 9 },
  description: { color: colors.muted, fontSize: 10, lineHeight: 16 },
  verificationValue: { color: colors.foreground, fontFamily: 'monospace', fontSize: 11, lineHeight: 17, backgroundColor: colors.background, borderRadius: 9, padding: 11, marginTop: 11 },
  hint: { color: colors.muted, fontSize: 9, lineHeight: 14, marginTop: 9 },
  dataCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 14, marginBottom: 17, gap: 9 },
  dataLine: { color: colors.foreground, fontFamily: 'monospace', fontSize: 11 },
  emptyText: { color: colors.muted, fontSize: 10, lineHeight: 16 },
  recordCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 13, marginBottom: 8 },
  recordHeading: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  recordType: { color: colors.accent, fontSize: 9, fontWeight: '800' },
  recordTtl: { color: colors.muted, fontSize: 8 },
  recordName: { color: colors.foreground, fontSize: 10, fontWeight: '600' },
  recordValue: { color: colors.muted, fontFamily: 'monospace', fontSize: 9, lineHeight: 14, marginTop: 4 },
  overviewSkeleton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, marginBottom: 18 },
  skeleton: { backgroundColor: colors.iconSurface, borderRadius: 5, opacity: 0.85 },
  iconSkeleton: { width: 44, height: 44, borderRadius: 13, marginRight: 12 },
  skeletonCopy: { flex: 1, gap: 8 },
  nameSkeleton: { width: '57%', height: 14 },
  dateSkeleton: { width: '38%', height: 9 },
  skeletonDivider: { height: 1, backgroundColor: colors.border, marginTop: 15, marginBottom: 13 },
  skeletonStats: { flexDirection: 'row', gap: 18 },
  statSkeleton: { width: '32%', height: 24 },
  sectionSkeleton: { width: '39%', height: 14, marginBottom: 10, marginTop: 5 },
  verificationSkeleton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 15, gap: 10, marginBottom: 17 },
  lineSkeleton: { width: '48%', height: 10 },
  longLineSkeleton: { width: '84%', height: 14 },
  recordSkeleton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 13, gap: 9, marginBottom: 8 },
  stateCard: { minHeight: 155, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 },
  stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  actionButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9, marginTop: 3 },
  actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
