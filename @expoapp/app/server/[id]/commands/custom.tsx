import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { runServerCustomCommand } from '@/services/servers';
import { ServerCommandHeader, ServerCommandMessage } from '@/components/server-command-ui';

// Execute an arbitrary command on the selected server.
export default function CustomCommandScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id, command: initialCommand } = useLocalSearchParams<{ id: string; command?: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const initialValue = Array.isArray(initialCommand) ? initialCommand[0] : initialCommand;
  const [command, setCommand] = useState(initialValue ?? '');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Run the entered command and display its captured output.
  async function executeCommand() {
    if (!session.token || !serverId || !command.trim() || running) return;
    setRunning(true);
    setError('');
    setOutput('');
    try {
      const result = await runServerCustomCommand(session.token, serverId, command.trim());
      setOutput(result.output || 'Command completed with no output.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to run this command.');
    } finally {
      setRunning(false);
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Custom command', headerShown: false }} />
    <ServerCommandHeader title="Custom command" onBack={() => router.back()} />
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Run a command</Text>
        <Text style={styles.subtitle}>The command runs on this server using its configured SSH account.</Text>
        <TextInput accessibilityLabel="Command" autoCapitalize="none" autoCorrect={false} multiline value={command} onChangeText={setCommand} placeholder="e.g. uptime" placeholderTextColor={colors.muted} style={styles.input} />
        <Pressable accessibilityRole="button" disabled={!command.trim() || running} onPress={() => void executeCommand()} style={[styles.runButton, (!command.trim() || running) && styles.buttonDisabled]}>
          {running ? <ActivityIndicator color="#07111f" /> : <Text style={styles.runText}>Run command</Text>}
        </Pressable>
        {error ? <ServerCommandMessage title="Command failed" message={error} /> : null}
        {output ? <View style={styles.outputCard}><View style={styles.outputHeading}><Text style={styles.outputTitle}>Output</Text><Text style={styles.outputStatus}>COMPLETE</Text></View><Text selectable style={styles.outputText}>{output}</Text></View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: 36 },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700', marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 16 },
  input: { minHeight: 135, color: colors.foreground, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 14, textAlignVertical: 'top', fontSize: 13, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }) },
  runButton: { minHeight: 47, backgroundColor: colors.accent, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 14 },
  buttonDisabled: { opacity: 0.5 },
  runText: { color: '#07111f', fontSize: 13, fontWeight: '700' },
  outputCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginTop: 15 },
  outputHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  outputTitle: { color: colors.foreground, fontSize: 13, fontWeight: '700' },
  outputStatus: { color: colors.success, fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  outputText: { color: colors.foreground, fontSize: 11, lineHeight: 17, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }) },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
