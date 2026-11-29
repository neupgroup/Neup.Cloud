import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { deleteNginxConfiguration, getNginxConfiguration, updateNginxConfiguration } from '@/services/servers';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';

// View, edit, deploy, and delete one Nginx configuration.
export default function NginxConfigurationDetailScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const params = useLocalSearchParams<{ id: string; configId: string }>();
  const serverId = Array.isArray(params.id) ? params.id[0] : params.id;
  const configId = Array.isArray(params.configId) ? params.configId[0] : params.configId;
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // Fetch the current configuration text from the server.
  const loadConfiguration = useCallback(async () => {
    if (!session.token || !serverId || !configId) return;
    setError('');
    try {
      const result = await getNginxConfiguration(session.token, serverId, configId);
      setContent(result.content || '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load this configuration.');
    } finally {
      setLoading(false);
    }
  }, [configId, serverId, session.token]);

  // Redirect signed-out users to authentication.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load the configuration after authentication is ready.
  useEffect(() => {
    if (session.token) void loadConfiguration();
  }, [loadConfiguration, session.token]);

  // Validate, deploy, and reload the edited configuration.
  async function saveConfiguration() {
    if (!session.token) return;
    setBusy('save');
    setError('');
    try {
      await updateNginxConfiguration(session.token, serverId, configId, content);
      Alert.alert('Configuration deployed', 'Nginx accepted the configuration and reloaded.');
      await loadConfiguration();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to deploy the configuration.');
    } finally {
      setBusy('');
    }
  }

  // Remove this configuration after the user confirms.
  function confirmDelete() {
    Alert.alert('Delete Nginx configuration?', `Remove ${configId} from this server?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteConfiguration() },
    ]);
  }

  // Delete this configuration and return to the configuration list.
  async function deleteConfiguration() {
    if (!session.token) return;
    setBusy('delete');
    try {
      await deleteNginxConfiguration(session.token, serverId, configId);
      router.replace(`/server/${encodeURIComponent(serverId)}/webservices/configurations/nginx`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to delete this configuration.');
      setBusy('');
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: configId || 'Nginx configuration', headerShown: false }} />
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><View style={styles.headerCopy}><Text style={styles.eyebrow}>NGINX CONFIGURATION</Text><Text numberOfLines={1} style={styles.title}>{configId}</Text></View><Pressable accessibilityRole="button" disabled={busy !== ''} onPress={confirmDelete} style={styles.deleteButton}><Text style={styles.deleteText}>{busy === 'delete' ? '…' : '⌫'}</Text></Pressable></View>
    <ScrollView contentContainerStyle={styles.content}>
      {loading ? <View accessibilityLabel="Loading configuration"><View style={styles.skeletonTitle} /><View style={styles.skeletonEditor} /></View> : error && !content ? <StateCard title="Couldn’t load configuration" message={error} onRetry={() => { setLoading(true); void loadConfiguration(); }} /> : <>
        <Text style={styles.description}>Edit the Nginx site file. Saving tests the configuration before reloading Nginx.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TextInput multiline value={content} onChangeText={setContent} autoCapitalize="none" autoCorrect={false} spellCheck={false} textAlignVertical="top" style={styles.editor} />
        <View style={styles.buttonRow}><ActionButton label="Save and deploy" busy={busy === 'save'} disabled={busy !== ''} onPress={() => void saveConfiguration()} primary /><ActionButton label="Delete" busy={busy === 'delete'} disabled={busy !== ''} onPress={confirmDelete} danger /></View>
      </>}
    </ScrollView>
  </SafeAreaView>;
}

// Show a reloadable error state when a configuration cannot be opened.
function StateCard({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return <View style={styles.stateCard}><Text style={styles.stateTitle}>{title}</Text><Text style={styles.muted}>{message}</Text><Pressable onPress={onRetry} style={styles.actionButton}><Text style={styles.actionText}>Try again</Text></Pressable></View>;
}

// Render a save, delete, or navigation action.
function ActionButton({ label, busy, disabled, onPress, primary = false, danger = false }: { label: string; busy: boolean; disabled: boolean; onPress: () => void; primary?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.actionButton, primary && styles.primaryButton, danger && styles.dangerButton, disabled && styles.disabled]}>{busy ? <ActivityIndicator size="small" color={primary ? '#07111f' : danger ? '#ff8585' : colors.accent} /> : <Text style={[styles.actionText, primary && styles.primaryText, danger && styles.dangerText]}>{label}</Text>}</Pressable>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }, backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, backText: { color: colors.foreground, fontSize: 30, lineHeight: 33, marginTop: -4 }, headerCopy: { flex: 1 }, eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }, title: { color: colors.foreground, fontSize: 16, fontWeight: '700', marginTop: 3 }, deleteButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#ff5a5a1c', alignItems: 'center', justifyContent: 'center' }, deleteText: { color: '#ff8585', fontSize: 19 }, content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 }, description: { color: colors.muted, fontSize: 11, lineHeight: 17, marginBottom: 13 }, editor: { minHeight: 420, color: colors.foreground, backgroundColor: '#0c1119', borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 13, fontSize: 10, lineHeight: 16, fontFamily: 'monospace' }, buttonRow: { flexDirection: 'row', gap: 9, marginTop: 12 }, actionButton: { minHeight: 42, flex: 1, borderRadius: 9, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 9 }, primaryButton: { backgroundColor: colors.accent }, dangerButton: { backgroundColor: '#ff5a5a1c' }, disabled: { opacity: 0.55 }, actionText: { color: colors.accent, fontSize: 11, fontWeight: '700' }, primaryText: { color: '#07111f' }, dangerText: { color: '#ff8585' }, error: { color: '#ff8585', fontSize: 11, marginBottom: 10 }, stateCard: { minHeight: 180, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, justifyContent: 'center', alignItems: 'center', gap: 9 }, stateTitle: { color: colors.foreground, fontSize: 15, fontWeight: '700' }, muted: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' }, skeletonTitle: { width: '55%', height: 16, borderRadius: 6, backgroundColor: colors.surface, marginBottom: 18 }, skeletonEditor: { height: 420, borderRadius: 12, backgroundColor: colors.surface }, center: { flex: 1, justifyContent: 'center', alignItems: 'center' } });
