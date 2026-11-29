import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServers } from '@/services/servers';

type DiagnosticEntry = { title: string; detail: string; at: string; ok: boolean };

// Present privacy-safe connectivity diagnostics for the authenticated app session.
export default function LoggerScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [entries, setEntries] = useState<DiagnosticEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Check the Cloud API and append a result without recording the auth token.
  const checkConnection = useCallback(async () => {
    if (!session.token) return;
    setLoading(true);
    const started = Date.now();
    try {
      const servers = await getServers(session.token);
      setEntries((current) => [{ title: 'Cloud API connected', detail: `Server list loaded · ${servers.length} server${servers.length === 1 ? '' : 's'} · ${Date.now() - started} ms`, at: new Date().toLocaleString(), ok: true }, ...current]);
    } catch (cause) {
      setEntries((current) => [{ title: 'Cloud API request failed', detail: cause instanceof Error ? cause.message : 'Unknown connection error.', at: new Date().toLocaleString(), ok: false }, ...current]);
    } finally {
      setLoading(false);
    }
  }, [session.token]);

  // Verify the session before showing diagnostics.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Logger', headerShown: false }} />
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>DIAGNOSTICS</Text>
      <Text style={styles.title}>Logger</Text>
      <Text style={styles.subtitle}>Check app connectivity. Session tokens and private account data are never written to this log.</Text>
      <Pressable accessibilityRole="button" disabled={loading || session.loading} onPress={() => void checkConnection()} style={styles.button}>
        {loading ? <ActivityIndicator color="#07111f" /> : <Text style={styles.buttonText}>Check Cloud connection</Text>}
      </Pressable>
      <Text style={styles.sectionTitle}>Recent checks</Text>
      {entries.length ? entries.map((entry, index) => <View key={`${entry.at}-${index}`} style={styles.entry}>
        <View style={[styles.dot, entry.ok ? styles.dotOkay : styles.dotError]} />
        <View style={styles.entryCopy}><Text style={styles.entryTitle}>{entry.title}</Text><Text style={styles.entryDetail}>{entry.detail}</Text><Text style={styles.entryTime}>{entry.at}</Text></View>
      </View>) : <View style={styles.empty}><Text style={styles.muted}>No checks have been run in this session.</Text></View>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 28, flexGrow: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 25, fontWeight: '700', marginTop: 5 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7 },
  button: { minHeight: 46, backgroundColor: colors.accent, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  buttonText: { color: '#07111f', fontSize: 12, fontWeight: '700' },
  sectionTitle: { color: colors.foreground, fontSize: 14, fontWeight: '700', marginTop: 26, marginBottom: 10 },
  entry: { flexDirection: 'row', gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, marginBottom: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
  dotOkay: { backgroundColor: colors.success },
  dotError: { backgroundColor: '#f87171' },
  entryCopy: { flex: 1 },
  entryTitle: { color: colors.foreground, fontSize: 12, fontWeight: '600' },
  entryDetail: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  entryTime: { color: colors.muted, fontSize: 9, marginTop: 6 },
  empty: { backgroundColor: colors.surface, borderRadius: 12, padding: 16 },
  muted: { color: colors.muted, fontSize: 11 },
});
