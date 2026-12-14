import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthColors } from '@/constants/theme';
import { ApiError, register } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function RegisterScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function runRegister() {
    setError('');
    setBusy(true);
    try {
      const { token } = await register(email.trim(), username.trim(), password);
      await signIn(token); // the route guard then redirects to the tabs
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.center}>
          <View style={styles.card}>
            <Text style={[styles.brand, { color: c.textHeading }]}>AREA</Text>
            <Text style={[styles.subtitle, { color: c.text }]}>Create your account</Text>

            {error ? <Text style={[styles.error, { color: c.danger }]}>{error}</Text> : null}

            <TextInput
              style={[styles.input, { borderColor: c.border, color: c.textHeading }]}
              placeholder="Email"
              placeholderTextColor={c.text}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={[styles.input, { borderColor: c.border, color: c.textHeading }]}
              placeholder="Username"
              placeholderTextColor={c.text}
              autoCapitalize="none"
              value={username}
              onChangeText={setUsername}
            />
            <TextInput
              style={[styles.input, { borderColor: c.border, color: c.textHeading }]}
              placeholder="Password"
              placeholderTextColor={c.text}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            <Pressable
              style={[styles.primary, { backgroundColor: c.accent }]}
              disabled={busy}
              onPress={runRegister}>
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Sign up</Text>
              )}
            </Pressable>

            <Pressable onPress={() => router.replace('/login')}>
              <Text style={[styles.link, { color: c.accent }]}>Already have an account? Log in</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  card: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 14 },
  brand: { fontSize: 34, fontWeight: '800', textAlign: 'center', letterSpacing: 1 },
  subtitle: { fontSize: 16, textAlign: 'center', marginBottom: 8 },
  error: { fontSize: 14, textAlign: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  primary: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  link: { textAlign: 'center', marginTop: 8, fontSize: 15 },
});
