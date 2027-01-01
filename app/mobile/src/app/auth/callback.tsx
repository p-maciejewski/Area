import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { AuthColors } from '@/constants/theme';
import { oauthCallback } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { errorText } from '@/lib/i18n';
import { consumeProvider } from '@/lib/oauth';
import { usePreferences } from '@/lib/preferences';

export default function OAuthCallbackScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { code, state } = useLocalSearchParams<{ code?: string; state?: string }>();
  const { t, language } = usePreferences();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;
    (async () => {
      WebBrowser.dismissBrowser();
      const provider = await consumeProvider();
      if (!provider || typeof code !== 'string' || typeof state !== 'string') {
        setError(t('invalidOAuth'));
        return;
      }
      try {
        const { token } = await oauthCallback(provider, code, state);
        await signIn(token);
        router.replace('/');
      } catch (e) {
        setError(errorText(e, t, language));
      }
    })();
  }, [code, state, router, signIn, t, language]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={styles.center}>
        {error ? (
          <>
            <Text style={[styles.error, { color: c.danger }]}>{error}</Text>
            <Pressable onPress={() => router.replace('/login')}>
              <Text style={[styles.link, { color: c.accent }]}>{t('backToLogin')}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <ActivityIndicator color={c.accent} />
            <Text style={[styles.text, { color: c.text }]}>{t('signingIn')}</Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  text: { fontSize: 16 },
  error: { fontSize: 15, textAlign: 'center' },
  link: { fontSize: 15, fontWeight: '600' },
});
