import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// Show the signed-in account profile and session controls.
export default function ProfileScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const profile = session.profile;
  const displayName = profile?.displayName || profile?.neupId || 'Neup Cloud user';

  // Clear the stored session and return to sign in.
  async function signOut() {
    await session.setToken(null);
    router.replace('/auth');
  }

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Profile', headerShown: false }} />
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>ACCOUNT</Text>
      <Text style={styles.title}>Profile</Text>
      <View style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{displayName.slice(0, 1).toUpperCase()}</Text></View>
        <Text style={styles.name}>{displayName}</Text>
        {profile?.neupId ? <Text style={styles.handle}>@{profile.neupId.replace(/^@/, '')}</Text> : null}
        <ProfileField label="Account ID" value={profile?.accountId} />
        <ProfileField label="Account type" value={profile?.accountType} />
        <ProfileField label="Session" value={session.authenticated ? 'Signed in' : 'Signed out'} />
      </View>
      <Text style={styles.sectionTitle}>Account tools</Text>
      <ProfileLink title="Logger" description="Browse project logs and ingestion keys." icon="≋" onPress={() => router.push('/logger')} />
      <ProfileLink title="Notifications" description="Review account and infrastructure updates." icon="↑" onPress={() => router.push('/updates')} />
      <ProfileLink title="Applications" description="Open and manage your deployed applications." icon="▦" onPress={() => router.push('/applications')} />
      <Pressable accessibilityRole="button" onPress={() => void signOut()} style={styles.signOut}><Text style={styles.signOutText}>Sign out</Text></Pressable>
    </ScrollView>
  </SafeAreaView>;
}

// Render a profile shortcut card for an account tool.
function ProfileLink({ title, description, icon, onPress }: { title: string; description: string; icon: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.toolCard}>
    <View style={styles.toolIcon}><Text style={styles.toolGlyph}>{icon}</Text></View>
    <View style={styles.toolCopy}><Text style={styles.toolTitle}>{title}</Text><Text style={styles.toolDescription}>{description}</Text></View>
    <Text style={styles.toolArrow}>›</Text>
  </Pressable>;
}

// Display one profile field with a readable fallback.
function ProfileField({ label, value }: { label: string; value?: string }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}</Text><Text numberOfLines={1} style={styles.fieldValue}>{value || '—'}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 28, flexGrow: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 25, fontWeight: '700', marginTop: 5, marginBottom: 20 },
  profileCard: { alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 17, padding: 18 },
  avatar: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  avatarText: { color: colors.accent, fontSize: 28, fontWeight: '700' },
  name: { color: colors.foreground, fontSize: 17, fontWeight: '700' },
  handle: { color: colors.muted, fontSize: 12, marginTop: 4, marginBottom: 12 },
  field: { width: '100%', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 12 },
  fieldLabel: { color: colors.muted, fontSize: 10 },
  fieldValue: { color: colors.foreground, fontSize: 12, fontWeight: '600', marginTop: 5 },
  sectionTitle: { color: colors.foreground, fontSize: 14, fontWeight: '700', marginTop: 22, marginBottom: 10 },
  toolCard: { minHeight: 70, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 11, marginBottom: 8 },
  toolIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  toolGlyph: { color: colors.accent, fontSize: 19, fontWeight: '700' },
  toolCopy: { flex: 1 },
  toolTitle: { color: colors.foreground, fontSize: 12, fontWeight: '700' },
  toolDescription: { color: colors.muted, fontSize: 9, lineHeight: 14, marginTop: 4 },
  toolArrow: { color: colors.muted, fontSize: 24, marginLeft: 8 },
  signOut: { alignItems: 'center', padding: 14, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, marginTop: 15 },
  signOutText: { color: '#f87171', fontSize: 13, fontWeight: '700' },
});
