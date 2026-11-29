import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { createNginxConfiguration } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

const INITIAL_NGINX_CONTENT = `server {
    listen 80;
    listen [::]:80;
    server_name example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}`;

// Create and deploy a new Nginx site file on one server.
export default function NewNginxConfigurationScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [name, setName] = useState('');
  const [content, setContent] = useState(INITIAL_NGINX_CONTENT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Submit a named site configuration and let the API test/reload Nginx.
  async function createConfiguration() {
    if (!session.token) return;
    if (!name.trim() || !content.trim()) {
      setError('Configuration name and contents are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createNginxConfiguration(session.token, serverId, name.trim(), content);
      Alert.alert('Configuration deployed', 'The Nginx site was created and Nginx reloaded.');
      router.replace(`/server/${encodeURIComponent(serverId)}/webservices/configurations/nginx/${encodeURIComponent(name.trim())}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create the Nginx configuration.');
    } finally {
      setSaving(false);
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'New Nginx configuration', headerShown: false }} />
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><View><Text style={styles.eyebrow}>WEBSERVICES</Text><Text style={styles.title}>New Nginx site</Text></View></View>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.description}>Enter a site name and Nginx server block. The app validates the configuration before enabling it.</Text>
      <Text style={styles.label}>CONFIGURATION NAME</Text><TextInput value={name} onChangeText={setName} placeholder="example.com" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={styles.nameInput} />
      <Text style={[styles.label, { marginTop: 18 }]}>NGINX CONFIGURATION</Text><TextInput multiline value={content} onChangeText={setContent} autoCapitalize="none" autoCorrect={false} spellCheck={false} textAlignVertical="top" style={styles.editor} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={saving} onPress={() => void createConfiguration()} style={[styles.submitButton, saving && styles.disabled]}>{saving ? <ActivityIndicator color="#07111f" /> : <Text style={styles.submitText}>Create and deploy</Text>}</Pressable>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }, backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 30, lineHeight: 33, marginTop: -4 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }, title: { color: colors.foreground, fontSize: 19, fontWeight: '700', marginTop: 3 }, content: { padding: spacing.lg, paddingBottom: 36 }, description: { color: colors.muted, fontSize: 11, lineHeight: 17, marginBottom: 20 }, label: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.9, marginBottom: 7 }, nameInput: { minHeight: 44, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 10, color: colors.foreground, fontSize: 12, paddingHorizontal: 12 }, editor: { minHeight: 380, color: colors.foreground, backgroundColor: '#0c1119', borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 13, fontSize: 10, lineHeight: 16, fontFamily: 'monospace' }, error: { color: '#ff8585', fontSize: 11, lineHeight: 16, marginTop: 11 }, submitButton: { minHeight: 46, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 15 }, submitText: { color: '#07111f', fontSize: 12, fontWeight: '700' }, disabled: { opacity: 0.65 }, center: { flex: 1, justifyContent: 'center', alignItems: 'center' } });
