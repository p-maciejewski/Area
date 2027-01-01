import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { TitleFont } from '@/constants/theme';
import { AuthProvider } from '@/lib/auth';
import { PreferencesProvider } from '@/lib/preferences';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  // Until it is loaded, the titles use the font of the phone
  useFonts({ [TitleFont]: require('@/assets/fonts/Oswald_500Medium.ttf') });
  return (
    <PreferencesProvider>
      <AuthProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <AnimatedSplashOverlay />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="login" />
            <Stack.Screen name="register" />
            <Stack.Screen name="server" />
            <Stack.Screen name="auth/callback" />
          </Stack>
        </ThemeProvider>
      </AuthProvider>
    </PreferencesProvider>
  );
}
