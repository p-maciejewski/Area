import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthColors } from '@/constants/theme';
import { getDefaultServerUrl, getServerUrl, pingServer, setServerUrl } from '@/lib/api';

export default function ServerScreen() {
  const router = useRouter();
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
        <View style={[styles.card, { backgroundColor: c.card }]}>
          <Text style={[styles.title, { color: c.textHeading }]}>Server address</Text>
          <Text style={[styles.hint, { color: c.text }]}>
            Address of the AREA server the app talks to.
          </Text>

          <TextInput
            style={[styles.input, { borderColor: c.border, color: c.textHeading }]}
            placeholder={getDefaultServerUrl()}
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

          {status === 'ok' ? <Text style={[styles.status, { color: '#4ade80' }]}>Server reachable</Text> : null}
          {status === 'ko' ? <Text style={[styles.status, { color: c.danger }]}>No answer from this address</Text> : null}

          <Pressable style={[styles.secondary, { borderColor: c.border }]} disabled={testing} onPress={test}>
            {testing ? (
              <ActivityIndicator color={c.textHeading} />
            ) : (
              <Text style={[styles.secondaryText, { color: c.textHeading }]}>Test connection</Text>
            )}
          </Pressable>

          <Pressable style={[styles.primary, { backgroundColor: c.btn, borderColor: c.border }]} onPress={save}>
            <Text style={[styles.primaryText, { color: c.textHeading }]}>Save</Text>
          </Pressable>

          <Pressable onPress={() => setUrl(getDefaultServerUrl())}>
            <Text style={[styles.link, { color: c.text }]}>Reset to default</Text>
          </Pressable>
          <Pressable onPress={() => router.back()}>
            <Text style={[styles.link, { color: c.textHeading }]}>Back</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  card: { width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: 16, padding: 28, gap: 12 },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  hint: { fontSize: 14, textAlign: 'center', marginBottom: 4 },
  input: { borderWidth: 2, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16 },
  status: { fontSize: 14, textAlign: 'center' },
  secondary: { borderWidth: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  secondaryText: { fontSize: 16, fontWeight: '500' },
  primary: { borderWidth: 1, borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  primaryText: { fontSize: 16, fontWeight: '600' },
  link: { textAlign: 'center', fontSize: 14, marginTop: 2 },
});
