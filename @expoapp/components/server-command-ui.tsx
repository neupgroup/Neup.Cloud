import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { colors, spacing } from '@base/theme';

// Render a consistent command section header with a back action.
export function ServerCommandHeader({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return <View style={styles.header}>
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
    <View style={styles.headerCopy}><Text style={styles.eyebrow}>SERVER COMMANDS</Text><Text numberOfLines={1} style={styles.headerTitle}>{title}</Text></View>
    {right}
  </View>;
}

// Render a tappable navigation row for a command area.
export function ServerCommandLink({ title, description, icon, onPress }: { title: string; description: string; icon: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.linkCard}>
    <View style={styles.linkIcon}><Text style={styles.linkGlyph}>{icon}</Text></View>
    <View style={styles.linkCopy}><Text style={styles.linkTitle}>{title}</Text><Text style={styles.linkDescription}>{description}</Text></View>
    <Text style={styles.chevron}>›</Text>
  </Pressable>;
}

// Render a common retryable screen state for command pages.
export function ServerCommandMessage({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel?: string; onAction?: () => void }) {
  return <View style={styles.messageCard}><Text style={styles.messageTitle}>{title}</Text><Text style={styles.messageText}>{message}</Text>{actionLabel && onAction ? <Pressable accessibilityRole="button" onPress={onAction} style={styles.actionButton}><Text style={styles.actionText}>{actionLabel}</Text></Pressable> : null}</View>;
}

const styles = StyleSheet.create({
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 13 },
  backButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.foreground, fontSize: 31, lineHeight: 34, marginTop: -4 },
  headerCopy: { flex: 1 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 },
  headerTitle: { color: colors.foreground, fontSize: 18, fontWeight: '700', marginTop: 3 },
  linkCard: { minHeight: 76, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 10 },
  linkIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.iconSurface, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  linkGlyph: { color: colors.accent, fontSize: 21 },
  linkCopy: { flex: 1 },
  linkTitle: { color: colors.foreground, fontSize: 14, fontWeight: '600' },
  linkDescription: { color: colors.muted, fontSize: 11, marginTop: 4 },
  chevron: { color: colors.muted, fontSize: 27, marginLeft: spacing.md },
  messageCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 20, alignItems: 'center', gap: 9 },
  messageTitle: { color: colors.foreground, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  messageText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  actionButton: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, backgroundColor: colors.iconSurface, marginTop: 3 },
  actionText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
});
