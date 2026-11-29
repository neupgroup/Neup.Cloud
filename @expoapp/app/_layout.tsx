import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@base/theme';
import { AuthSessionProvider } from '@/@neup/auth/AuthSessionProvider';

// Configure the root navigation stack and shared status bar.
export default function RootLayout() {
  return (
    <AuthSessionProvider authRoute="/auth" successRoute="/">
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
    </AuthSessionProvider>
  );
}
