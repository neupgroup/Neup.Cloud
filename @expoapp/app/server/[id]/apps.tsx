import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

const appExamples = [
  { name: 'Web applications', description: 'Deploy and manage your websites and APIs.', icon: '↗', tint: '#4b9bff' },
  { name: 'Worker processes', description: 'Run background jobs and scheduled tasks.', icon: '⌘', tint: '#aa8cff' },
  { name: 'Databases', description: 'Connect the data services running on this server.', icon: '◫', tint: '#35c98a' },
];

// Show the app management entry point for a selected server.
export default function ServerAppsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;

  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  if (session.loading || !session.authenticated) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><Text style={styles.muted}>Loading server apps…</Text></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: 'Apps', headerShown: false }} />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>SERVER</Text>
          <Text style={styles.title}>Applications</Text>
        </View>
        <View style={styles.serverBadge}><Text style={styles.serverBadgeText}>#{serverId || '—'}</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <View style={styles.introIcon}><Text style={styles.introGlyph}>▦</Text></View>
          <Text style={styles.introTitle}>Build on this server</Text>
          <Text style={styles.introText}>Deploy apps, run services, and keep everything organized in one place.</Text>
          <Pressable accessibilityRole="button" onPress={() => {}} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>＋  Create an application</Text>
          </Pressable>
        </View>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>What you can manage</Text>
          <Text style={styles.sectionCaption}>ON THIS SERVER</Text>
        </View>
        {appExamples.map((item) => <AppTypeCard key={item.name} {...item} />)}
        <View style={styles.note}>
          <View style={styles.noteDot} />
          <Text style={styles.noteText}>Your apps will appear here after they’re created.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// Present one supported application category.
function AppTypeCard({ name, description, icon, tint }: { name: string; description: string; icon: string; tint: string }) {
  return (
    <View style={styles.card}>
      <View style={[styles.categoryIcon, { backgroundColor: `${tint}1A` }]}><Text style={[styles.categoryGlyph, { color: tint }]}>{icon}</Text></View>
      <View style={styles.cardCopy}><Text style={styles.cardTitle}>{name}</Text><Text style={styles.cardDescription}>{description}</Text></View>
      <Text style={styles.chevron}>›</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: colors.foreground, fontSize: 21, fontWeight: '700', marginTop: 2 },
  serverBadge: { borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6 },
  serverBadgeText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  content: { padding: spacing.lg, paddingBottom: 36 },
  intro: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 20, alignItems: 'flex-start' },
  introIcon: { height: 44, width: 44, borderRadius: 13, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  introGlyph: { color: colors.accent, fontSize: 23, fontWeight: '700' },
  introTitle: { color: colors.foreground, fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  introText: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 7, maxWidth: 300 },
  primaryButton: { backgroundColor: colors.accent, borderRadius: 11, paddingHorizontal: 15, paddingVertical: 12, marginTop: 19 },
  primaryButtonText: { color: '#07111f', fontSize: 13, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 29, marginBottom: 13 },
  sectionTitle: { color: colors.foreground, fontSize: 16, fontWeight: '600' },
  sectionCaption: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  card: { minHeight: 78, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, marginBottom: 10 },
  categoryIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  categoryGlyph: { fontSize: 21, fontWeight: '600' },
  cardCopy: { flex: 1 },
  cardTitle: { color: colors.foreground, fontSize: 14, fontWeight: '600' },
  cardDescription: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 4, paddingRight: 8 },
  chevron: { color: colors.muted, fontSize: 24, marginLeft: 4 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10, paddingHorizontal: 3 },
  noteDot: { height: 6, width: 6, borderRadius: 3, backgroundColor: colors.accent },
  noteText: { color: colors.muted, fontSize: 11 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { color: colors.muted, fontSize: 14 },
});
