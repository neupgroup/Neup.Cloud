import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Show a concise account dashboard with links to the main app areas.
export default function HomeScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const name = session.profile?.displayName || session.profile?.neupId || 'there';

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Home', headerShown: false }} />
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>NEUP CLOUD</Text>
      <Text style={styles.title}>Hello, {name}</Text>
      <Text style={styles.subtitle}>Your cloud services, together in one place.</Text>
      <Text style={styles.sectionTitle}>Workspace</Text>
      <DashboardCard title="Servers" description="View active servers and open server controls." icon="⌘" onPress={() => router.push('/servers')} />
      <DashboardCard title="Domains" description="Manage connected domains and find domain names." icon="◎" onPress={() => router.push('/domains')} />
      <Text style={styles.sectionTitle}>Account activity</Text>
      <DashboardCard title="Notifications" description="See updates across your account and infrastructure." icon="↑" onPress={() => router.push('/updates')} />
    </ScrollView>
  </SafeAreaView>;
}

// Render a dashboard destination card with an arrow indicating navigation.
function DashboardCard({ title, description, icon, onPress }: { title: string; description: string; icon: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.card}>
    <View style={styles.icon}><Text style={styles.iconText}>{icon}</Text></View>
    <View style={styles.cardCopy}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.cardDescription}>{description}</Text></View>
    <Text style={styles.chevron}>›</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 },
  eyebrow: { color: colors.accent, fontSize: 10, fontWeight: '700', letterSpacing: 1.6 },
  title: { color: colors.foreground, fontSize: 27, fontWeight: '700', marginTop: 6 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 23 },
  sectionTitle: { color: colors.foreground, fontSize: 14, fontWeight: '700', marginBottom: 10, marginTop: 3 },
  card: { minHeight: 77, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 12, marginBottom: 9 },
  icon: { width: 41, height: 41, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  iconText: { color: colors.accent, fontSize: 20, fontWeight: '700' },
  cardCopy: { flex: 1 },
  cardTitle: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  cardDescription: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  chevron: { color: colors.muted, fontSize: 25, marginLeft: 9 },
});
