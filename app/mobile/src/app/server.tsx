import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/text';
import { AuthColors, TitleFont } from '@/constants/theme';
import { getDefaultServerUrl, getServerUrl, pingServer, setServerUrl } from '@/lib/api';
import { usePreferences } from '@/lib/preferences';

export default function SettingsScreen() {
  const router = useRouter();
  const { t } = usePreferences();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [url, setUrl] = useState(getServerUrl());
  const [status, setStatus] = useState<null | 'ok' | 'ko'>(null);
  const [testing, setTesting] = useState(false);

  async function test() {
    setStatus(null);
    setTesting(true);
    const ok = await pingServer(url);
    setStatus(ok ? 'ok' : 'ko');
    setTesting(false);
  }

  async function save() {
    await setServerUrl(url);
    router.back();
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={styles.center}>
        <View style={styles.card}>
          <Text style={[styles.title, { color: c.textHeading }]}>{t('serverAddress')}</Text>
          <Text style={[styles.hint, { color: c.text }]}>
            {t('serverHint')}
          </Text>

          <TextInput
            style={[styles.input, { borderColor: c.control, color: c.textHeading }]}
            accessibilityLabel={t('serverAddress')}
            placeholder="http://10.0.2.2:8000"
            placeholderTextColor={c.text}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            value={url}
            onChangeText={(v) => {
              setUrl(v);
              setStatus(null);
            }}
          />

          {status === 'ok' ? (
            <Text style={[styles.status, { color: c.accent }]}>{t('serverReachable')}</Text>
          ) : null}
          {status === 'ko' ? (
            <Text style={[styles.status, { color: c.danger }]}>{t('serverSilent')}</Text>
          ) : null}

          <Pressable
            style={[styles.secondary, { borderColor: c.control }]}
            disabled={testing}
            onPress={test}>
            {testing ? (
              <ActivityIndicator color={c.textHeading} />
            ) : (
              <Text style={[styles.secondaryText, { color: c.textHeading }]}>{t('testConnection')}</Text>
            )}
          </Pressable>

          <Pressable style={[styles.primary, { backgroundColor: c.accent }]} onPress={save}>
            <Text style={[styles.primaryText, { color: c.onAccent }]}>{t('save')}</Text>
          </Pressable>

          <Pressable onPress={() => setUrl(getDefaultServerUrl())}>
            <Text style={[styles.link, { color: c.text }]}>
              {t('resetDefault')} ({getDefaultServerUrl()})
            </Text>
          </Pressable>

          <Pressable onPress={() => router.back()}>
            <Text style={[styles.link, { color: c.accent }]}>{t('back')}</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  card: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 12 },
  title: { fontFamily: TitleFont, fontSize: 24, textAlign: 'center' },
  hint: { fontSize: 14, textAlign: 'center', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  status: { fontSize: 14, textAlign: 'center' },
  secondary: { borderWidth: 1, borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
  secondaryText: { fontSize: 16, fontWeight: '500' },
  primary: { borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  primaryText: { fontSize: 16, fontWeight: '600' },
  link: { textAlign: 'center', marginTop: 4, fontSize: 14 },
});
