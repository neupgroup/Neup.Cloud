import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { colors, spacing } from '@base/theme';
import { useAuthSession } from '@/@neup/auth/AuthSessionProvider';
import { getAccountNotifications, type AccountNotification } from '@/services/notifications';

// Show the authenticated account's notification center.
export default function UpdatesScreen() {
  const router = useRouter();
  const session = useAuthSession();
  const [notifications, setNotifications] = useState<AccountNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const loadingMoreRef = useRef(false);

  // Load the first page of notifications for the signed-in account.
  const loadNotifications = useCallback(async () => {
    if (!session.token) return;
    setError('');
    try {
      const result = await getAccountNotifications(session.token);
      setNotifications(result.notifications);
      setHasMore(result.hasMore);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.token]);

  // Load additional account notifications when the list reaches its end.
  const loadMoreNotifications = useCallback(async () => {
    if (!session.token || !hasMore || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const result = await getAccountNotifications(session.token, notifications.length);
      setNotifications((current) => [...current, ...result.notifications]);
      setHasMore(result.hasMore);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load more notifications.');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, notifications.length, session.token]);

  // Redirect signed-out sessions to the app sign-in screen.
  useEffect(() => {
    if (!session.loading && !session.authenticated) router.replace('/auth');
  }, [router, session.authenticated, session.loading]);

  // Load notifications after authentication is ready.
  useEffect(() => {
    if (session.token) void loadNotifications();
  }, [loadNotifications, session.token]);

  // Refresh the first notification page with pull-to-refresh.
  const refreshNotifications = useCallback(() => {
    setRefreshing(true);
    void loadNotifications();
  }, [loadNotifications]);

  if (session.loading || !session.authenticated) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <Stack.Screen options={{ title: 'Updates', headerShown: false }} />
    <FlatList
      data={notifications}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} onRefresh={refreshNotifications} />}
      onEndReached={() => void loadMoreNotifications()}
      onEndReachedThreshold={0.45}
      ListHeaderComponent={<View style={styles.header}><Text style={styles.eyebrow}>ACCOUNT</Text><Text style={styles.title}>Notifications</Text><Text style={styles.subtitle}>Updates and activity across your Neup.Cloud account.</Text></View>}
      ListEmptyComponent={<View style={styles.empty}>{loading ? <ActivityIndicator color={colors.accent} /> : <><Text style={styles.emptyTitle}>{error ? 'Notifications unavailable' : 'You’re all caught up'}</Text><Text style={styles.muted}>{error || 'New account and infrastructure updates will appear here.'}</Text></>}</View>}
      renderItem={({ item }) => <NotificationCard notification={item} />}
      ListFooterComponent={loadingMore ? <View style={styles.footer}><ActivityIndicator color={colors.accent} /><Text style={styles.muted}>Loading more notifications…</Text></View> : error && notifications.length ? <Text style={styles.loadMoreError}>{error}</Text> : undefined}
    />
  </SafeAreaView>;
}

// Render one account notification with its read state and timestamp.
function NotificationCard({ notification }: { notification: AccountNotification }) {
  const title = notification.title || notification.message || notification.type;
  return <View style={styles.notificationCard}>
    <View style={styles.notificationIcon}><Text style={styles.notificationGlyph}>•</Text></View>
    <View style={styles.notificationCopy}>
      <View style={styles.notificationHeading}><Text style={styles.notificationTitle}>{title}</Text>{!notification.read ? <View style={styles.unreadDot} /> : null}</View>
      {notification.message && notification.message !== title ? <Text style={styles.notificationMessage}>{notification.message}</Text> : null}
      <Text style={styles.notificationMeta}>{notification.type} · {formatDate(notification.createdAt)}</Text>
    </View>
  </View>;
}

// Format a notification timestamp for the device locale.
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 30, flexGrow: 1 },
  header: { marginBottom: 18 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.foreground, fontSize: 25, fontWeight: '700', marginTop: 5 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  notificationCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 13, marginBottom: 9 },
  notificationIcon: { width: 37, height: 37, borderRadius: 11, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center' },
  notificationGlyph: { color: colors.accent, fontSize: 24, fontWeight: '700', lineHeight: 25 },
  notificationCopy: { flex: 1 },
  notificationHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  notificationTitle: { color: colors.foreground, flex: 1, fontSize: 12, fontWeight: '700' },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  notificationMessage: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  notificationMeta: { color: colors.muted, fontSize: 9, marginTop: 7, textTransform: 'capitalize' },
  empty: { minHeight: 180, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 9 },
  emptyTitle: { color: colors.foreground, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, paddingVertical: 17 },
  loadMoreError: { color: '#ff9b9b', fontSize: 10, textAlign: 'center', padding: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
