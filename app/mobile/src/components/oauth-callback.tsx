// Screen opened by the provider with a code: finishes the exchange, or says why it failed.
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Message, SubmitButton, useAuthColors } from '@/components/form';
import { Text } from '@/components/text';
import { errorText } from '@/lib/i18n';
import { usePreferences } from '@/lib/preferences';

export function OAuthCallback(props: {
  waiting: string;
  backLabel: string;
  onBack: () => void;
  // Called once. Leaves the screen when it succeeds.
  finish: (code: string, state: string) => Promise<void>;
}) {
  const { code, state, error: refusal } = useLocalSearchParams<Record<string, string>>();
  const { t, language } = usePreferences();
  const c = useAuthColors();
  const { finish } = props;
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;
    (async () => {
      WebBrowser.dismissBrowser();
      if (refusal) {
        setError(t('oauthRefused'));
        return;
      }
      if (typeof code !== 'string' || typeof state !== 'string') {
        setError(t('invalidOAuth'));
        return;
      }
      try {
        await finish(code, state);
      } catch (e) {
        setError(errorText(e, t, language));
      }
    })();
  }, [code, state, refusal, finish, t, language]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={styles.center}>
        {error ? (
          <>
            <Message error text={error} />
            <SubmitButton look="quiet" label={props.backLabel} onPress={props.onBack} />
          </>
        ) : (
          <>
            <ActivityIndicator color={c.accent} />
            <Text style={[styles.text, { color: c.text }]}>{props.waiting}</Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingHorizontal: 24 },
  text: { fontSize: 16 },
});
