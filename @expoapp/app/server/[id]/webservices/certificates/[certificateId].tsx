import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { deleteSslCertificate, getSslCertificate, reissueSslCertificate, verifySslCertificateChallenge, type CertificateIssueResult, type SslCertificateDetails } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Show certificate metadata and provide reissue and delete actions.
export default function CertificateDetailScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const params = useLocalSearchParams<{ id: string; certificateId: string }>();
  const serverId = Array.isArray(params.id) ? params.id[0] : params.id;
  const certificateId = Array.isArray(params.certificateId) ? params.certificateId[0] : params.certificateId;
  const [certificate, setCertificate] = useState<SslCertificateDetails | null>(null);
  const [challenge, setChallenge] = useState<CertificateIssueResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // Load certificate details by its server filename.
  const loadCertificate = useCallback(async () => {
    if (!session.token || !serverId || !certificateId) return;
    setError('');
    try {
      setCertificate(await getSslCertificate(session.token, serverId, certificateId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load certificate details.');
    } finally {
      setLoading(false);
    }
  }, [certificateId, serverId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch certificate details after authentication is ready.
  useEffect(() => {
    if (session.token) void loadCertificate();
  }, [loadCertificate, session.token]);

  // Reissue the certificate and retain any DNS challenge for verification.
  async function reissue() {
    if (!session.token) return;
    setBusy('reissue');
    setError('');
    try {
      const result = await reissueSslCertificate(session.token, serverId, certificateId);
      if (result.actionRequired === 'dns-verification') setChallenge(result);
      else {
        setChallenge(null);
        Alert.alert('Certificate reissued', result.message || 'The certificate was renewed.');
        await loadCertificate();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to reissue this certificate.');
    } finally {
      setBusy('');
    }
  }

  // Complete Certbot DNS validation using the displayed TXT record.
  async function verifyChallenge() {
    if (!session.token || !certificate || !challenge?.sessionId) return;
    setBusy('verify');
    setError('');
    try {
      const result = await verifySslCertificateChallenge(session.token, serverId, certificateId.replace(/\.pem$/, ''), certificate.sans.length ? certificate.sans : [certificate.commonName], challenge.sessionId);
      if (!result.success) throw new Error(result.error || 'Certificate verification failed.');
      setChallenge(null);
      Alert.alert('Certificate reissued', result.message || 'The certificate was renewed.');
      await loadCertificate();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to verify the DNS challenge.');
    } finally {
      setBusy('');
    }
  }

  // Ask before deleting a certificate that may be referenced by Nginx.
  function confirmDelete() {
    Alert.alert('Delete certificate?', `Remove the certificate for ${certificate?.commonName || certificateId}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void removeCertificate() },
    ]);
  }

  // Delete the certificate and return to the certificate list.
  async function removeCertificate() {
    if (!session.token) return;
    setBusy('delete');
    try {
      await deleteSslCertificate(session.token, serverId, certificateId);
      router.replace(`/server/${encodeURIComponent(serverId)}/webservices/certificates`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to delete this certificate.');
      setBusy('');
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: certificate?.commonName || 'Certificate', headerShown: false }} />
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><View style={styles.headerCopy}><Text style={styles.eyebrow}>SSL CERTIFICATE</Text><Text numberOfLines={1} style={styles.title}>{certificate?.commonName || certificateId}</Text></View><Pressable accessibilityRole="button" onPress={confirmDelete} style={styles.deleteButton}><Text style={styles.deleteText}>{busy === 'delete' ? '…' : '⌫'}</Text></Pressable></View>
    <ScrollView contentContainerStyle={styles.content}>
      {loading ? <View accessibilityLabel="Loading certificate"><View style={styles.skeletonCard} /><View style={[styles.skeletonCard, { height: 180 }]} /></View> : error && !certificate ? <StateCard title="Couldn’t load certificate" message={error} onRetry={() => { setLoading(true); void loadCertificate(); }} /> : certificate ? <>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.card}><Text style={styles.commonName}>{certificate.commonName}</Text><Text style={styles.fileName}>{certificate.fileName}</Text><InfoRow label="VALID FROM" value={formatDate(certificate.notBefore)} /><InfoRow label="EXPIRES" value={certificate.validUntil ? formatDate(certificate.validUntil) : 'Unknown'} /><InfoRow label="ISSUER" value={certificate.issuer.split('CN=')[1] || certificate.issuer || 'Unknown'} /><InfoRow label="SERIAL" value={certificate.serial || '—'} /></View>
        <View style={styles.actionRow}><ActionButton label="Reissue certificate" busy={busy === 'reissue'} disabled={busy !== ''} onPress={() => void reissue()} primary /><ActionButton label="Delete" busy={busy === 'delete'} disabled={busy !== ''} onPress={confirmDelete} danger /></View>
        {certificate.sans.length ? <View style={styles.card}><Text style={styles.sectionTitle}>Domains</Text>{certificate.sans.map((domain) => <Text key={domain} style={styles.domain}>{domain}</Text>)}</View> : null}
        {challenge ? <View style={styles.challengeCard}><Text style={styles.sectionTitle}>DNS verification required</Text><Text style={styles.helper}>Add this TXT record, wait for DNS to propagate, then verify.</Text><InfoRow label="RECORD" value={challenge.dnsRecord || ''} /><Text selectable style={styles.challengeValue}>{challenge.challenge}</Text><ActionButton label="Verify and finish" busy={busy === 'verify'} disabled={busy !== ''} onPress={() => void verifyChallenge()} primary /></View> : null}
        <View style={styles.card}><Text style={styles.sectionTitle}>Certificate details</Text><Text selectable style={styles.certificateText}>{certificate.fullText || 'Certificate text unavailable.'}</Text></View>
      </> : null}
    </ScrollView>
  </SafeAreaView>;
}

// Display one labeled certificate field.
function InfoRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.infoRow}><Text style={styles.infoLabel}>{label}</Text><Text selectable style={styles.infoValue}>{value}</Text></View>;
}

// Render one reissue or delete action.
function ActionButton({ label, busy, disabled, onPress, primary = false, danger = false }: { label: string; busy: boolean; disabled: boolean; onPress: () => void; primary?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.actionButton, primary && styles.primaryAction, danger && styles.dangerAction, disabled && styles.disabled]}>{busy ? <ActivityIndicator size="small" color={primary ? '#07111f' : danger ? '#ff8585' : colors.accent} /> : <Text style={[styles.actionText, primary && styles.primaryText, danger && styles.dangerText]}>{label}</Text>}</Pressable>;
}

// Show a retryable load error.
function StateCard({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.helper}>{message}</Text><Pressable onPress={onRetry} style={styles.actionButton}><Text style={styles.actionText}>Try again</Text></Pressable></View>;
}

// Format certificate timestamps consistently for compact cards.
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }, backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 30, lineHeight: 33, marginTop: -4 }, headerCopy: { flex: 1 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }, title: { color: colors.foreground, fontSize: 16, fontWeight: '700', marginTop: 3 }, deleteButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#ff5a5a1c', alignItems: 'center', justifyContent: 'center' }, deleteText: { color: '#ff8585', fontSize: 19 }, content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 }, card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 }, commonName: { color: colors.foreground, fontSize: 17, fontWeight: '700' }, fileName: { color: colors.muted, fontSize: 9, marginTop: 5, marginBottom: 8 }, infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingTop: 12 }, infoLabel: { color: colors.muted, fontSize: 8, fontWeight: '700', letterSpacing: 0.6 }, infoValue: { color: colors.foreground, fontSize: 9, flex: 1, textAlign: 'right' }, actionRow: { flexDirection: 'row', gap: 9, marginBottom: 10 }, actionButton: { minHeight: 42, flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, paddingVertical: 9, borderRadius: 9, backgroundColor: colors.iconSurface, marginTop: 6 }, primaryAction: { backgroundColor: colors.accent }, dangerAction: { backgroundColor: '#ff5a5a1c' }, disabled: { opacity: 0.5 }, actionText: { color: colors.accent, fontSize: 10, fontWeight: '700' }, primaryText: { color: '#07111f' }, dangerText: { color: '#ff8585' }, sectionTitle: { color: colors.foreground, fontSize: 13, fontWeight: '700', marginBottom: 8 }, domain: { color: colors.muted, fontSize: 10, paddingVertical: 4 }, challengeCard: { backgroundColor: colors.surface, borderColor: colors.accent, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 }, helper: { color: colors.muted, fontSize: 10, lineHeight: 16 }, challengeValue: { color: colors.foreground, backgroundColor: colors.background, borderRadius: 8, padding: 10, fontSize: 10, marginTop: 10 }, certificateText: { color: colors.muted, fontSize: 9, lineHeight: 14, fontFamily: 'monospace' }, error: { color: '#ff8585', fontSize: 11, marginBottom: 10 }, skeletonCard: { height: 240, borderRadius: 14, backgroundColor: colors.surface, marginBottom: 12 }, stateCard: { minHeight: 180, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 20, justifyContent: 'center', alignItems: 'center', gap: 9 }, center: { flex: 1, justifyContent: 'center', alignItems: 'center' } });
