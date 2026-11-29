import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { getSslCertificates, type SslCertificate } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// List SSL certificates installed on one server.
export default function CertificatesScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [certificates, setCertificates] = useState<SslCertificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Fetch certificate metadata from the server certificates API.
  const loadCertificates = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      setCertificates(await getSslCertificates(session.token, serverId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load certificates.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load certificates after authentication is ready.
  useEffect(() => {
    if (session.token) void loadCertificates();
  }, [loadCertificates, session.token]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'SSL certificates', headerShown: false }} />
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><View style={styles.headerCopy}><Text style={styles.eyebrow}>WEBSERVICES</Text><Text style={styles.title}>SSL certificates</Text></View><Pressable accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/webservices/certificates/new`)} style={styles.addButton}><Text style={styles.addText}>＋</Text></Pressable></View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={() => { setRefreshing(true); void loadCertificates(); }} />}>
      {loading ? <View accessibilityLabel="Loading certificates">{[0, 1, 2].map((item) => <View key={item} style={styles.skeleton}><View style={styles.skeletonLine} /><View style={[styles.skeletonLine, { width: '65%', marginTop: 11 }]} /><View style={[styles.skeletonLine, { width: '43%', marginTop: 16 }]} /></View>)}</View> : error ? <StateCard title="Couldn’t load certificates" message={error} actionLabel="Try again" onAction={() => { setLoading(true); void loadCertificates(); }} /> : certificates.length ? certificates.map((certificate) => <Pressable key={certificate.fileName} accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId)}/webservices/certificates/${encodeURIComponent(certificate.fileName)}`)} style={styles.card}>
        <View style={styles.cardHeading}><Text numberOfLines={1} style={styles.cardTitle}>{certificate.commonName}</Text><Text style={[styles.badge, certificateStatus(certificate.validUntil).tone === 'valid' ? styles.validBadge : certificateStatus(certificate.validUntil).tone === 'expired' ? styles.expiredBadge : styles.unknownBadge]}>{certificateStatus(certificate.validUntil).label}</Text></View>
        <Text style={styles.fileName}>{certificate.fileName}</Text><View style={styles.metaRow}><Text style={styles.metaLabel}>Issuer</Text><Text numberOfLines={1} style={styles.metaValue}>{certificate.issuer.split('CN=')[1] || certificate.issuer || '—'}</Text></View><View style={styles.metaRow}><Text style={styles.metaLabel}>Expires</Text><Text style={styles.metaValue}>{certificate.validUntil ? new Date(certificate.validUntil).toLocaleDateString() : 'Unknown'}</Text></View>
      </Pressable>) : <StateCard title="No certificates found" message="Issue a certificate for a domain to enable HTTPS on your server." actionLabel="Create certificate" onAction={() => router.push(`/server/${encodeURIComponent(serverId)}/webservices/certificates/new`)} />}
    </ScrollView>
  </SafeAreaView>;
}

// Show a recoverable error or empty state.
function StateCard({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel: string; onAction: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.stateMessage}>{message}</Text><Pressable accessibilityRole="button" onPress={onAction} style={styles.actionButton}><Text style={styles.actionText}>{actionLabel}</Text></Pressable></View>;
}

// Determine validity from the certificate expiration date.
function certificateStatus(validUntil: string | null) {
  if (!validUntil) return { label: 'Unknown', tone: 'unknown' };
  const daysLeft = Math.floor((new Date(validUntil).getTime() - Date.now()) / 86400000);
  if (daysLeft < 0) return { label: 'Expired', tone: 'expired' };
  if (daysLeft < 30) return { label: `${daysLeft} days left`, tone: 'expired' };
  return { label: 'Valid', tone: 'valid' };
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }, backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 30, lineHeight: 33, marginTop: -4 }, headerCopy: { flex: 1 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }, title: { color: colors.foreground, fontSize: 19, fontWeight: '700', marginTop: 3 }, addButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' }, addText: { color: colors.accent, fontSize: 24 }, content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 }, card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 10 }, cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, cardTitle: { color: colors.foreground, fontSize: 14, fontWeight: '700', flex: 1 }, badge: { overflow: 'hidden', borderRadius: 6, fontSize: 8, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 5 }, validBadge: { color: '#37c978', backgroundColor: '#37c97820' }, expiredBadge: { color: '#ff8585', backgroundColor: '#ff5a5a20' }, unknownBadge: { color: colors.muted, backgroundColor: colors.iconSurface }, fileName: { color: colors.muted, fontSize: 9, marginTop: 5 }, metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 13 }, metaLabel: { color: colors.muted, fontSize: 9 }, metaValue: { color: colors.foreground, fontSize: 9, flex: 1, textAlign: 'right' }, skeleton: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 15, height: 118, marginBottom: 9 }, skeletonLine: { width: '82%', height: 11, borderRadius: 5, backgroundColor: colors.iconSurface }, stateCard: { flex: 1, minHeight: 190, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, justifyContent: 'center', alignItems: 'center', gap: 9 }, stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700', textAlign: 'center' }, stateMessage: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' }, actionButton: { backgroundColor: colors.iconSurface, borderRadius: 9, paddingHorizontal: 14, paddingVertical: 10, marginTop: 5 }, actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' }, center: { flex: 1, justifyContent: 'center', alignItems: 'center' } });
