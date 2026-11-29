import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServerPackageDetails, getServerUpdates, updateServerPackage, type PackageUpdate, type ServerPackageDetails } from '@/services/servers';

// Show details for one available package update and allow applying it.
export default function ServerPackageUpdateScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id, packageCode } = useLocalSearchParams<{ id: string; packageCode: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const packageName = Array.isArray(packageCode) ? packageCode[0] : packageCode;
  const [details, setDetails] = useState<ServerPackageDetails | null>(null);
  const [packageUpdate, setPackageUpdate] = useState<PackageUpdate | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');

  // Fetch package metadata and check whether the upgrade is still available.
  const loadPackage = useCallback(async () => {
    if (!session.token || !serverId || !packageName) return;
    setError('');
    try {
      const [packageDetails, updates] = await Promise.all([
        getServerPackageDetails(session.token, serverId, packageName),
        getServerUpdates(session.token, serverId),
      ]);
      setDetails(packageDetails);
      setPackageUpdate(updates.find((update) => update.name === packageName) ?? null);
      setUpdated(false);
      setOutput('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load package details.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [packageName, serverId, session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load the package after authentication is ready.
  useEffect(() => {
    if (session.token) void loadPackage();
  }, [loadPackage, session.token]);

  // Refresh package details from the pull gesture.
  const refreshPackage = useCallback(() => {
    setRefreshing(true);
    void loadPackage();
  }, [loadPackage]);

  // Apply the package upgrade and refresh the available-updates list.
  async function applyUpdate() {
    if (!session.token || !serverId || !packageName || updating) return;
    setUpdating(true);
    setError('');
    try {
      const result = await updateServerPackage(session.token, serverId, packageName);
      setUpdated(true);
      setPackageUpdate(null);
      setOutput(result.output || 'Package update completed successfully.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update this package.');
    } finally {
      setUpdating(false);
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: packageName || 'Package update', headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>SYSTEM UPDATE</Text><Text numberOfLines={1} style={styles.headerTitle}>{packageName || 'Package details'}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh package details" onPress={refreshPackage} style={styles.refreshButton}><Text style={styles.refreshText}>↻</Text></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshPackage} tintColor={colors.accent} />}>
      {loading ? <View style={styles.stateCard}><ActivityIndicator color={colors.accent} /><Text style={styles.muted}>Loading package details…</Text></View> : error && !details ? <View style={styles.stateCard}><Text style={styles.stateTitle}>Couldn’t load package</Text><Text style={styles.muted}>{error}</Text><Pressable accessibilityRole="button" onPress={refreshPackage} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> : <>
        <Text style={styles.title}>{packageName}</Text>
        <Text style={styles.subtitle}>{updated ? 'Update completed' : packageUpdate ? 'Update available' : 'No update currently available'}</Text>
        {packageUpdate ? <View style={styles.versionCard}>
          <View style={styles.versionRow}><Version label="CURRENT VERSION" value={packageUpdate.currentVersion} /><Text style={styles.versionArrow}>→</Text><Version label="AVAILABLE VERSION" value={packageUpdate.newVersion} highlighted /></View>
          <View style={styles.metaRow}><Text style={styles.metaLabel}>Architecture</Text><Text style={styles.metaValue}>{packageUpdate.architecture || '—'}</Text></View>
          <View style={styles.metaRow}><Text style={styles.metaLabel}>Source</Text><Text style={styles.metaValue}>{packageUpdate.path || '—'}</Text></View>
        </View> : <View style={styles.stateCard}><View style={[styles.stateIcon, updated && styles.successIcon]}><Text style={[styles.stateGlyph, updated && styles.successGlyph]}>{updated ? '✓' : 'i'}</Text></View><Text style={styles.stateTitle}>{updated ? 'Package updated' : 'Update no longer available'}</Text><Text style={styles.muted}>{updated ? 'The package upgrade finished successfully.' : 'Refresh the updates list to check for the latest package version.'}</Text></View>}

        <View style={styles.detailsCard}><Text style={styles.sectionTitle}>About this package</Text><Text style={styles.description}>{details?.description || 'No description available.'}</Text>{details?.homepage ? <Text selectable style={styles.homepage}>{details.homepage}</Text> : null}</View>
        {error ? <View style={styles.errorCard}><Text style={styles.errorText}>{error}</Text></View> : null}
        {output ? <View style={styles.outputCard}><Text style={styles.sectionTitle}>Update output</Text><Text selectable style={styles.output}>{output}</Text></View> : null}
        <Pressable accessibilityRole="button" disabled={!packageUpdate || updating || updated} onPress={() => void applyUpdate()} style={[styles.updateButton, (!packageUpdate || updating || updated) && styles.updateButtonDisabled]}>
          {updating ? <ActivityIndicator color="#07111f" /> : <Text style={styles.updateButtonText}>{updated ? 'Package updated' : 'Update package'}</Text>}
        </Pressable>
      </>}
    </ScrollView>
  </SafeAreaView>;
}

// Display one package version with a descriptive caption.
function Version({ label, value, highlighted = false }: { label: string; value: string; highlighted?: boolean }) {
  return <View style={styles.versionBlock}><Text style={styles.versionLabel}>{label}</Text><Text numberOfLines={2} style={[styles.versionValue, highlighted && styles.versionValueHighlighted]}>{value || '—'}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  headerTitle: { color: colors.foreground, fontSize: 17, fontWeight: '700', marginTop: 3 },
  refreshButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  refreshText: { color: colors.accent, fontSize: 23 },
  content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700', marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 5, marginBottom: 16 },
  versionCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 15, marginBottom: 12 },
  versionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 13 },
  versionBlock: { flex: 1 },
  versionLabel: { color: colors.muted, fontSize: 8, fontWeight: '700', letterSpacing: 0.6 },
  versionValue: { color: colors.foreground, fontSize: 11, fontWeight: '600', marginTop: 5 },
  versionValueHighlighted: { color: colors.accent },
  versionArrow: { color: colors.muted, fontSize: 17 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, marginTop: 3 },
  metaLabel: { color: colors.muted, fontSize: 11 },
  metaValue: { color: colors.foreground, fontSize: 11, fontWeight: '600' },
  detailsCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 15, marginBottom: 12 },
  sectionTitle: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  description: { color: colors.muted, fontSize: 12, lineHeight: 19, marginTop: 9 },
  homepage: { color: colors.accent, fontSize: 10, marginTop: 10 },
  stateCard: { minHeight: 140, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 },
  stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  stateIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.iconSurface, marginBottom: 2 },
  stateGlyph: { color: colors.accent, fontSize: 18, fontWeight: '700' },
  successIcon: { backgroundColor: '#35c98a1a' },
  successGlyph: { color: colors.success },
  retry: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, backgroundColor: colors.iconSurface, marginTop: 3 },
  retryText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  errorCard: { backgroundColor: '#ff8f8f1a', borderRadius: 10, padding: 11, marginBottom: 12 },
  errorText: { color: '#ff9b9b', fontSize: 11, lineHeight: 16 },
  outputCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 14, marginBottom: 12 },
  output: { color: colors.foreground, fontSize: 10, lineHeight: 16, marginTop: 8 },
  updateButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: 11, marginTop: 3 },
  updateButtonDisabled: { opacity: 0.55 },
  updateButtonText: { color: '#07111f', fontSize: 13, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
