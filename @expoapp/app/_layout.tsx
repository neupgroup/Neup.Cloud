import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@base/theme';
import { AuthSessionProvider } from '@/@neup/auth/AuthSessionProvider';
import { BottomNavigation } from '@/components/bottom-navigation';
import { usePathname } from 'expo-router';

// Configure the root navigation stack and shared status bar.
export default function RootLayout() {
  const pathname = usePathname();
  const showNavigation = pathname !== '/auth' && !pathname.startsWith('/auth/');
  return (
    <AuthSessionProvider authRoute="/auth" successRoute="/">
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
      {showNavigation ? <BottomNavigation /> : null}
    </AuthSessionProvider>
  );
}
