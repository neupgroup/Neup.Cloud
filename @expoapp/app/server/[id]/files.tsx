import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getServerFiles, type ServerFile } from '@/services/servers';

// Browse a server directory using its account-authorized file API.
export default function ServerFilesScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const { id, path: initialPath } = useLocalSearchParams<{ id: string; path?: string }>();
  const serverId = Array.isArray(id) ? id[0] : id;
  const requestedPath = Array.isArray(initialPath) ? initialPath[0] : initialPath;
  const [path, setPath] = useState(requestedPath || '/');
  const [files, setFiles] = useState<ServerFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load the current directory and preserve any API error for the empty state.
  const loadDirectory = useCallback(async (directory = path) => {
    if (!session.token || !serverId) return;
    setError('');
    try {
      setFiles(await getServerFiles(session.token, serverId, directory));
      setPath(directory);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load this directory.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [path, serverId, session.token]);

  // Redirect expired sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Fetch the initial directory after authentication is ready.
  useEffect(() => {
    if (session.token) void loadDirectory(requestedPath || '/');
  }, [session.token, serverId]);

  // Resolve an item's absolute path within the current directory.
  function itemPath(name: string) {
    return `${path.replace(/\/$/, '')}/${name}` || `/${name}`;
  }

  // Navigate to the current directory's parent.
  function openParent() {
    if (path === '/') return;
    const parent = path.replace(/\/$/, '').split('/').slice(0, -1).join('/') || '/';
    void loadDirectory(parent);
  }

  if (session.loading || !session.authenticated) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'File manager', headerShown: false }} />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
      <View style={styles.headerCopy}><Text style={styles.eyebrow}>SERVER</Text><Text style={styles.title}>File manager</Text></View>
      <Pressable accessibilityRole="button" onPress={() => void loadDirectory(path)} style={styles.refreshButton}><Text style={styles.refreshText}>↻</Text></Pressable>
    </View>
    <View style={styles.pathBar}><Text numberOfLines={1} style={styles.pathText}>{path}</Text><Text style={styles.pathCaption}>SERVER PATH</Text></View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadDirectory(path); }} tintColor={colors.accent} />}>
      {path !== '/' ? <Pressable accessibilityRole="button" onPress={openParent} style={styles.fileRow}><View style={styles.folderIcon}><Text style={styles.folderGlyph}>↰</Text></View><View style={styles.fileCopy}><Text style={styles.fileName}>Parent folder</Text><Text style={styles.fileDetail}>Go up one level</Text></View></Pressable> : null}
      {loading ? <View style={styles.center}><ActivityIndicator color={colors.accent} /></View> : error ? <View style={styles.empty}><Text style={styles.emptyTitle}>Couldn’t open folder</Text><Text style={styles.muted}>{error}</Text><Pressable onPress={() => void loadDirectory(path)} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> : files.length ? files.map((file) => <FileRow key={`${file.name}-${file.type}`} file={file} onPress={() => {
        if (file.type === 'directory') void loadDirectory(itemPath(file.name));
      }} />) : <View style={styles.empty}><Text style={styles.emptyTitle}>This folder is empty</Text><Text style={styles.muted}>There are no files or folders at this path.</Text></View>}
    </ScrollView>
  </SafeAreaView>;
}

// Render one remote file or directory row.
function FileRow({ file, onPress }: { file: ServerFile; onPress: () => void }) {
  const folder = file.type === 'directory';
  return <Pressable accessibilityRole={folder ? 'button' : undefined} onPress={onPress} disabled={!folder} style={styles.fileRow}>
    <View style={[styles.folderIcon, !folder && styles.fileIcon]}><Text style={[styles.folderGlyph, !folder && styles.fileGlyph]}>{folder ? '▰' : file.type === 'symlink' ? '↗' : '▤'}</Text></View>
    <View style={styles.fileCopy}><Text numberOfLines={1} style={styles.fileName}>{file.name}</Text><Text style={styles.fileDetail}>{folder ? 'Folder' : `${formatBytes(file.size)} · ${file.permissions}`}</Text></View>
    {folder ? <Text style={styles.chevron}>›</Text> : null}
  </Pressable>;
}

// Format file sizes for a compact list subtitle.
function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
  return `${value.toFixed(1)} ${units[unit]}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 20, fontWeight: '700', marginTop: 3 },
  refreshButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  refreshText: { color: colors.accent, fontSize: 23 },
  pathBar: { paddingHorizontal: spacing.lg, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
  pathText: { color: colors.foreground, fontSize: 12, fontWeight: '600' },
  pathCaption: { color: colors.muted, fontSize: 8, fontWeight: '700', letterSpacing: 1, marginTop: 4 },
  content: { padding: spacing.lg, paddingBottom: 36, flexGrow: 1 },
  fileRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 8, gap: 11 },
  folderIcon: { width: 39, height: 39, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.iconSurface },
  fileIcon: { backgroundColor: colors.surface },
  folderGlyph: { color: colors.accent, fontSize: 19 },
  fileGlyph: { color: colors.muted },
  fileCopy: { flex: 1 },
  fileName: { color: colors.foreground, fontSize: 13, fontWeight: '600' },
  fileDetail: { color: colors.muted, fontSize: 10, marginTop: 4 },
  chevron: { color: colors.muted, fontSize: 23 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 22, marginTop: 20, gap: 9 },
  emptyTitle: { color: colors.foreground, fontSize: 15, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  retry: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 9, backgroundColor: colors.iconSurface, marginTop: 5 },
  retryText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
