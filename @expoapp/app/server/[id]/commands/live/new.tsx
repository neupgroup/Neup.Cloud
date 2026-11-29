import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { createLiveCommandInstance, getLiveCommandInstance, runLiveServerCommand } from '@/services/servers';
import { ServerCommandHeader, ServerCommandMessage } from '@/components/server-command-ui';

type TerminalLine = { id: number; command: string; output: string };

// Create or resume a server live terminal and execute commands in it.
export default function LiveCommandScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id, instance } = useLocalSearchParams<{ id: string; instance?: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const requestedInstanceId = Array.isArray(instance) ? instance[0] : instance;
  const [instanceId, setInstanceId] = useState('');
  const [cwd, setCwd] = useState('~');
  const [command, setCommand] = useState('');
  const [lines, setLines] = useState<TerminalLine[]>([]);
  const [initializing, setInitializing] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  // Load an existing terminal or create a fresh session on the server.
  const initializeSession = useCallback(async () => {
    if (!session.token || !serverId) return;
    setInitializing(true);
    setError('');
    try {
      if (requestedInstanceId) {
        const existing = await getLiveCommandInstance(session.token, serverId, requestedInstanceId);
        const sessionId = existing?.id ?? requestedInstanceId;
        const created = existing ?? await createLiveCommandInstance(session.token, serverId, sessionId);
        setInstanceId(sessionId);
        setCwd(created.cwd || '~');
      } else {
        const sessionId = createSessionId();
        const created = await createLiveCommandInstance(session.token, serverId, sessionId);
        setInstanceId(created.id || sessionId);
        setCwd(created.cwd || '~');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to open a live terminal.');
    } finally {
      setInitializing(false);
    }
  }, [requestedInstanceId, serverId, session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Initialize the session when the authenticated server route is ready.
  useEffect(() => {
    if (session.token) void initializeSession();
  }, [initializeSession, session.token]);

  // Execute the input in the current terminal session.
  async function submitCommand() {
    const nextCommand = command.trim();
    if (!session.token || !serverId || !instanceId || !nextCommand || running) return;
    setCommand('');
    setRunning(true);
    setError('');
    try {
      const result = await runLiveServerCommand(session.token, serverId, instanceId, nextCommand);
      setCwd(result.cwd || cwd);
      setLines((current) => [...current, { id: Date.now(), command: nextCommand, output: result.output || '' }]);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to execute this command.');
      setCommand(nextCommand);
    } finally {
      setRunning(false);
    }
  }

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Live terminal', headerShown: false }} />
    <ServerCommandHeader title="Live terminal" onBack={() => router.back()} />
    {initializing ? <View style={styles.center}><ActivityIndicator color={colors.accent} /><Text style={styles.loadingText}>Connecting to server…</Text></View> : error && !instanceId ? <View style={styles.content}><ServerCommandMessage title="Couldn’t open terminal" message={error} actionLabel="Try again" onAction={() => void initializeSession()} /></View> : <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.terminalHeader}><Text numberOfLines={1} style={styles.cwd}>{cwd}</Text><Text style={styles.sessionBadge}>LIVE</Text></View>
      <ScrollView ref={scrollRef} style={styles.terminal} contentContainerStyle={styles.terminalContent} keyboardShouldPersistTaps="handled">
        {!lines.length ? <Text style={styles.welcome}>Connected. Enter a command below to get started.</Text> : lines.map((line) => <View key={line.id} style={styles.terminalBlock}>
          <Text style={styles.prompt}>{cwd} $ {line.command}</Text>
          {line.output ? <Text selectable style={styles.output}>{line.output}</Text> : <Text style={styles.emptyOutput}>Command completed with no output.</Text>}
        </View>)}
        {running ? <View style={styles.runningRow}><ActivityIndicator color={colors.accent} size="small" /><Text style={styles.runningText}>Running command…</Text></View> : null}
      </ScrollView>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <View style={styles.inputBar}>
        <Text style={styles.inputPrompt}>$</Text>
        <TextInput accessibilityLabel="Terminal command" autoCapitalize="none" autoCorrect={false} value={command} onChangeText={setCommand} onSubmitEditing={() => void submitCommand()} returnKeyType="send" placeholder="Enter command" placeholderTextColor={colors.muted} style={styles.input} editable={!running} />
        <Pressable accessibilityRole="button" accessibilityLabel="Run command" disabled={!command.trim() || running} onPress={() => void submitCommand()} style={[styles.sendButton, (!command.trim() || running) && styles.sendDisabled]}><Text style={styles.sendText}>↑</Text></Pressable>
      </View>
    </KeyboardAvoidingView>}
  </SafeAreaView>;
}

// Generate a compact unique identifier for a text-keyed live session.
function createSessionId() {
  return `expo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: spacing.lg, paddingTop: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { color: colors.muted, fontSize: 12 },
  terminalHeader: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  cwd: { color: colors.muted, flex: 1, fontSize: 10, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }) },
  sessionBadge: { color: colors.success, fontSize: 8, fontWeight: '800', letterSpacing: 1 },
  terminal: { flex: 1, backgroundColor: '#070b12' },
  terminalContent: { padding: 15, paddingBottom: 30, flexGrow: 1 },
  welcome: { color: colors.muted, fontSize: 11, lineHeight: 18, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }) },
  terminalBlock: { marginBottom: 15 },
  prompt: { color: colors.accent, fontSize: 11, lineHeight: 18, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }) },
  output: { color: colors.foreground, fontSize: 11, lineHeight: 17, marginTop: 4, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }) },
  emptyOutput: { color: colors.muted, fontSize: 10, marginTop: 4 },
  runningRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8 },
  runningText: { color: colors.muted, fontSize: 10 },
  errorText: { color: '#ff8f8f', paddingHorizontal: spacing.lg, paddingTop: 8, fontSize: 11 },
  inputBar: { minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, gap: 9, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  inputPrompt: { color: colors.accent, fontSize: 17, fontWeight: '700' },
  input: { flex: 1, minHeight: 42, color: colors.foreground, fontSize: 12, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }) },
  sendButton: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  sendDisabled: { opacity: 0.45 },
  sendText: { color: '#07111f', fontSize: 20, fontWeight: '700' },
});
