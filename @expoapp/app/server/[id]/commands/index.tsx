import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getSavedServerCommands, type SavedServerCommand } from '@/services/servers';
import { ServerCommandHeader, ServerCommandLink, ServerCommandMessage } from '@/components/server-command-ui';

// Show command tools and saved shortcuts for the selected server.
export default function ServerCommandsScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const [commands, setCommands] = useState<SavedServerCommand[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load the available saved command shortcuts.
  const loadCommands = useCallback(async () => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      setCommands(await getSavedServerCommands(session.token, serverId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load saved commands.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [serverId, session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch command shortcuts after authentication is ready.
  useEffect(() => {
    if (session.token) void loadCommands();
  }, [loadCommands, session.token]);

  // Refresh the saved shortcut list.
  const refreshCommands = useCallback(() => {
    setRefreshing(true);
    void loadCommands();
  }, [loadCommands]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Commands', headerShown: false }} />
    <ServerCommandHeader title="Commands" onBack={() => router.back()} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshCommands} tintColor={colors.accent} />}>
      <Text style={styles.title}>Run commands</Text>
      <Text style={styles.subtitle}>Choose how to work with commands on this server.</Text>
      <ServerCommandLink title="Custom command" description="Run a one-off command over SSH." icon="$" onPress={() => router.push(`/server/${encodeURIComponent(serverId ?? '')}/commands/custom`)} />
      <ServerCommandLink title="Live terminal" description="Open or resume an interactive command session." icon="›_" onPress={() => router.push(`/server/${encodeURIComponent(serverId ?? '')}/commands/live/instances`)} />
      <ServerCommandLink title="Command logs" description="Review commands and their output." icon="≡" onPress={() => router.push(`/server/${encodeURIComponent(serverId ?? '')}/commands/logs`)} />

      <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Saved commands</Text><Text style={styles.sectionCaption}>{commands.length}</Text></View>
      {loading ? <View style={styles.loadingCard}><ActivityIndicator color={colors.accent} /></View> : error ? <ServerCommandMessage title="Couldn’t load commands" message={error} actionLabel="Try again" onAction={refreshCommands} /> : commands.length ? commands.map((command) => <Pressable key={command.id} accessibilityRole="button" onPress={() => router.push(`/server/${encodeURIComponent(serverId ?? '')}/commands/custom?command=${encodeURIComponent(command.command)}`)} style={styles.savedCard}>
        <View style={styles.savedHeading}><Text numberOfLines={1} style={styles.savedName}>{command.name}</Text><Text style={styles.chevron}>›</Text></View>
        {command.description ? <Text style={styles.savedDescription}>{command.description}</Text> : null}
        <Text numberOfLines={2} style={styles.commandCode}>{command.command}</Text>
      </Pressable>) : <ServerCommandMessage title="No saved commands" message="Saved command shortcuts from the web command manager will appear here." />}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 36 },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700', marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 17 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, marginBottom: 12 },
  sectionTitle: { color: colors.foreground, fontSize: 16, fontWeight: '600' },
  sectionCaption: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  savedCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 9 },
  savedHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  savedName: { color: colors.foreground, flex: 1, fontSize: 13, fontWeight: '700' },
  savedDescription: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  commandCode: { color: colors.accent, backgroundColor: colors.background, borderRadius: 8, padding: 10, fontSize: 10, marginTop: 10 },
  chevron: { color: colors.muted, fontSize: 22 },
  loadingCard: { minHeight: 100, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderRadius: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
