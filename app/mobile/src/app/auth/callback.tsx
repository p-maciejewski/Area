import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthColors } from '@/constants/theme';
import { ApiError, oauthCallback } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { consumeProvider } from '@/lib/oauth';

export default function OAuthCallbackScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { code, state } = useLocalSearchParams<{ code?: string; state?: string }>();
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
        setError('Invalid OAuth response.');
        return;
      }
      try {
        const { token } = await oauthCallback(provider, code, state);
        await signIn(token);
        router.replace('/');
      } catch (e) {
        setError(e instanceof ApiError ? e.message : String(e));
      }
    })();
  }, [code, state, router, signIn]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={styles.center}>
        {error ? (
          <>
            <Text style={[styles.error, { color: c.danger }]}>{error}</Text>
            <Pressable onPress={() => router.replace('/login')}>
              <Text style={[styles.link, { color: c.textHeading }]}>Back to login</Text>
            </Pressable>
          </>
        ) : (
          <>
            <ActivityIndicator color={c.textHeading} />
            <Text style={[styles.text, { color: c.text }]}>Signing you in…</Text>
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
