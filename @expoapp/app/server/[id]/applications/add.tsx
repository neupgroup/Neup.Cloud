import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { createServerApplication } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

const languages = ['node', 'next', 'python', 'php', 'laravel', 'go', 'custom'];

// Collect application metadata and create an application mapped to this server.
export default function AddServerApplicationScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [repository, setRepository] = useState('');
  const [language, setLanguage] = useState('node');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Validate the required fields, create the application, and open its details.
  async function submitApplication() {
    if (!session.token || !serverId) return;
    if (!name.trim() || !location.trim()) {
      setError('Application name and server directory are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const application = await createServerApplication(session.token, serverId, {
        name: name.trim(), location: location.trim(), language, ...(repository.trim() ? { repository: repository.trim() } : {}),
      });
      router.replace(`/server/${encodeURIComponent(serverId)}/applications/${encodeURIComponent(application.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create this application.');
    } finally {
      setSaving(false);
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Add application', headerShown: false }} />
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><View><Text style={styles.eyebrow}>SERVER</Text><Text style={styles.title}>Add application</Text></View></View>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.intro}>Register an application directory on this server to view its status, logs, files, and repository controls.</Text>
      <Field label="APPLICATION NAME" value={name} onChangeText={setName} placeholder="my-app" autoCapitalize="none" />
      <Field label="SERVER DIRECTORY" value={location} onChangeText={setLocation} placeholder="/var/www/my-app" autoCapitalize="none" />
      <Text style={styles.label}>RUNTIME</Text>
      <View style={styles.languageGrid}>{languages.map((item) => <Pressable key={item} accessibilityRole="button" onPress={() => setLanguage(item)} style={[styles.languageOption, language === item && styles.languageSelected]}><Text style={[styles.languageText, language === item && styles.languageTextSelected]}>{item === 'next' ? 'Next.js' : item === 'node' ? 'Node.js' : item.charAt(0).toUpperCase() + item.slice(1)}</Text></Pressable>)}</View>
      <Field label="REPOSITORY (OPTIONAL)" value={repository} onChangeText={setRepository} placeholder="https://github.com/owner/repository" autoCapitalize="none" />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={saving} onPress={() => void submitApplication()} style={[styles.submitButton, saving && styles.disabled]}>{saving ? <ActivityIndicator color="#07111f" /> : <Text style={styles.submitText}>Create application</Text>}</Pressable>
    </ScrollView>
  </SafeAreaView>;
}

// Render a labeled application form field.
function Field({ label, value, onChangeText, placeholder, autoCapitalize }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; autoCapitalize: 'none' | 'sentences' }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted} autoCapitalize={autoCapitalize} autoCorrect={false} style={styles.input} /></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 }, backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 }, title: { color: colors.foreground, fontSize: 20, fontWeight: '700', marginTop: 3 }, content: { padding: spacing.lg, paddingBottom: 36 }, intro: { color: colors.muted, fontSize: 12, lineHeight: 19, marginBottom: 23 }, field: { marginBottom: 19 }, label: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.9, marginBottom: 7 }, input: { minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.surface, color: colors.foreground, fontSize: 12, paddingHorizontal: 12 }, languageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 20 }, languageOption: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 9 }, languageSelected: { borderColor: colors.accent, backgroundColor: colors.iconSurface }, languageText: { color: colors.muted, fontSize: 10, fontWeight: '600' }, languageTextSelected: { color: colors.accent }, error: { color: '#ff8585', fontSize: 11, lineHeight: 16, marginBottom: 12 }, submitButton: { minHeight: 46, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 5 }, submitText: { color: '#07111f', fontSize: 12, fontWeight: '700' }, disabled: { opacity: 0.65 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
