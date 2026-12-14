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
import { useAuth } from '@/lib/auth';

export default function SettingsTab() {
  const { signOut } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [url, setUrl] = useState(getServerUrl());
  const [status, setStatus] = useState<null | 'ok' | 'ko'>(null);
  const [testing, setTesting] = useState(false);
  const [saved, setSaved] = useState(false);

  async function test() {
    setStatus(null);
    setTesting(true);
    const ok = await pingServer(url);
    setStatus(ok ? 'ok' : 'ko');
    setTesting(false);
  }

  async function save() {
    await setServerUrl(url);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={styles.container}>
        <Text style={[styles.title, { color: c.textHeading }]}>Settings</Text>

        <View style={[styles.card, { backgroundColor: c.card }]}>
          <Text style={[styles.section, { color: c.textHeading }]}>Server address</Text>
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

          <View style={styles.row}>
            <Pressable
              style={[styles.secondary, { borderColor: c.border }]}
              disabled={testing}
              onPress={test}>
              {testing ? (
                <ActivityIndicator color={c.textHeading} />
              ) : (
                <Text style={[styles.secondaryText, { color: c.textHeading }]}>Test</Text>
              )}
            </Pressable>
            <Pressable style={[styles.primary, { backgroundColor: c.btn, borderColor: c.border }]} onPress={save}>
              <Text style={[styles.primaryText, { color: c.textHeading }]}>{saved ? 'Saved' : 'Save'}</Text>
            </Pressable>
          </View>

          <Pressable onPress={() => setUrl(getDefaultServerUrl())}>
            <Text style={[styles.link, { color: c.text }]}>Reset to default</Text>
          </Pressable>
        </View>

        <View style={styles.spacer} />

        <Pressable style={[styles.logout, { borderColor: c.danger }]} onPress={signOut}>
          <Text style={[styles.logoutText, { color: c.danger }]}>Log out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 20, gap: 16 },
  title: { fontSize: 28, fontWeight: '700' },
  card: { borderRadius: 14, padding: 18, gap: 12 },
  section: { fontSize: 15, fontWeight: '600' },
  input: { borderWidth: 2, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  status: { fontSize: 14 },
  row: { flexDirection: 'row', gap: 12 },
  secondary: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  secondaryText: { fontSize: 16, fontWeight: '500' },
  primary: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  primaryText: { fontSize: 16, fontWeight: '600' },
  link: { fontSize: 14 },
  spacer: { flex: 1 },
  logout: { borderWidth: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  logoutText: { fontSize: 16, fontWeight: '600' },
});
