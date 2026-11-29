import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { colors } from '@base/theme';

const tabs = [
  { label: 'Home', path: '/', icon: '⌂' },
  { label: 'Servers', path: '/servers', icon: '▣' },
  { label: 'Domains', path: '/domains', icon: '◎' },
  { label: 'Profile', path: '/profile', icon: '●' },
] as const;

// Provide the main Expo app destinations in a persistent bottom bar.
export function BottomNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  return <View style={styles.bar}>
    {tabs.map((tab) => {
      const active = tab.path === '/' ? pathname === '/' : pathname === tab.path || pathname.startsWith(`${tab.path}/`);
      return <Pressable key={tab.path} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => router.push(tab.path)} style={styles.item}>
        <Text style={[styles.icon, active && styles.active]}>{tab.icon}</Text><Text style={[styles.label, active && styles.active]}>{tab.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  bar: { minHeight: 66, flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingBottom: 5 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  icon: { color: colors.muted, fontSize: 20 },
  label: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  active: { color: colors.accent },
});
