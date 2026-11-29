import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { issueSslCertificate, verifySslCertificateChallenge, type CertificateIssueResult } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Request a TLS certificate and guide users through wildcard DNS validation.
export default function NewCertificateScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [domainsText, setDomainsText] = useState('');
  const [name, setName] = useState('');
  const [challenge, setChallenge] = useState<CertificateIssueResult | null>(null);
  const [domains, setDomains] = useState<string[]>([]);
  const [certificateName, setCertificateName] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Issue a certificate for the entered domains and retain any DNS challenge.
  async function requestCertificate() {
    if (!session.token) return;
    const requestedDomains = [...new Set(domainsText.split(/[\n,\s]+/).map((domain) => domain.trim().toLowerCase()).filter(Boolean))];
    if (!requestedDomains.length) {
      setError('Enter at least one domain name.');
      return;
    }
    const requestedName = name.trim() || requestedDomains[0].replace(/^\*\./, '');
    const sessionId = `expo-cert-${Date.now()}`;
    setBusy('issue');
    setError('');
    try {
      const result = await issueSslCertificate(session.token, serverId, requestedName, requestedDomains, sessionId);
      if (!result.success) throw new Error(result.error || 'Certificate issuance failed.');
      if (result.actionRequired === 'dns-verification') {
        setDomains(requestedDomains);
        setCertificateName(requestedName);
        setChallenge({ ...result, sessionId: result.sessionId || sessionId });
      } else {
        router.replace(`/server/${encodeURIComponent(serverId)}/webservices/certificates`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to issue this certificate.');
    } finally {
      setBusy('');
    }
  }

  // Finish the wildcard certificate request after DNS has propagated.
  async function verifyChallenge() {
    if (!session.token || !challenge?.sessionId) return;
    setBusy('verify');
    setError('');
    try {
      const result = await verifySslCertificateChallenge(session.token, serverId, certificateName, domains, challenge.sessionId);
      if (!result.success) throw new Error(result.error || 'Certificate verification failed.');
      router.replace(`/server/${encodeURIComponent(serverId)}/webservices/certificates`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to verify this certificate.');
    } finally {
      setBusy('');
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'New certificate', headerShown: false }} />
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><View><Text style={styles.eyebrow}>WEBSERVICES</Text><Text style={styles.title}>New certificate</Text></View></View>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.description}>Issue a Let's Encrypt certificate. For wildcard domains, the app will ask you to add a DNS TXT record before finishing.</Text>
      <Text style={styles.label}>DOMAIN NAMES</Text><TextInput multiline value={domainsText} onChangeText={setDomainsText} editable={!challenge} placeholder={'example.com\nwww.example.com\n*.example.com'} placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={[styles.input, styles.domainsInput]} />
      <Text style={styles.label}>CERTIFICATE NAME (OPTIONAL)</Text><TextInput value={name} onChangeText={setName} editable={!challenge} placeholder="example.com" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={styles.input} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {challenge ? <View style={styles.challengeCard}><Text style={styles.challengeTitle}>Add this DNS TXT record</Text><Text style={styles.recordName}>{challenge.dnsRecord}</Text><Text selectable style={styles.recordValue}>{challenge.challenge}</Text><Text style={styles.helper}>After adding the record and waiting for DNS propagation, verify to complete issuance.</Text><Pressable accessibilityRole="button" disabled={busy !== ''} onPress={() => void verifyChallenge()} style={styles.submitButton}>{busy === 'verify' ? <ActivityIndicator color="#07111f" /> : <Text style={styles.submitText}>Verify and issue</Text>}</Pressable></View> : <Pressable accessibilityRole="button" disabled={busy !== ''} onPress={() => void requestCertificate()} style={[styles.submitButton, busy !== '' && styles.disabled]}>{busy === 'issue' ? <ActivityIndicator color="#07111f" /> : <Text style={styles.submitText}>Issue certificate</Text>}</Pressable>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }, backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 30, lineHeight: 33, marginTop: -4 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }, title: { color: colors.foreground, fontSize: 19, fontWeight: '700', marginTop: 3 }, content: { padding: spacing.lg, paddingBottom: 36 }, description: { color: colors.muted, fontSize: 11, lineHeight: 18, marginBottom: 20 }, label: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.8, marginBottom: 7, marginTop: 13 }, input: { minHeight: 44, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, color: colors.foreground, paddingHorizontal: 12, fontSize: 12 }, domainsInput: { minHeight: 112, paddingTop: 11, textAlignVertical: 'top' }, error: { color: '#ff8585', fontSize: 11, lineHeight: 16, marginTop: 12 }, submitButton: { minHeight: 46, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 19 }, submitText: { color: '#07111f', fontSize: 12, fontWeight: '700' }, disabled: { opacity: 0.65 }, challengeCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accent, borderRadius: 14, padding: 14, marginTop: 20 }, challengeTitle: { color: colors.foreground, fontSize: 13, fontWeight: '700' }, recordName: { color: colors.accent, fontSize: 11, marginTop: 13 }, recordValue: { color: colors.foreground, backgroundColor: colors.background, borderRadius: 8, padding: 10, fontSize: 10, marginTop: 7 }, helper: { color: colors.muted, fontSize: 10, lineHeight: 16, marginTop: 11 }, center: { flex: 1, justifyContent: 'center', alignItems: 'center' } });
