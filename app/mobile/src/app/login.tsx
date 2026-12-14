import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthColors } from '@/constants/theme';
import { ApiError, login } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { loginWithProvider } from '@/lib/oauth';

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<null | 'email' | 'google' | 'github'>(null);

  async function runLogin() {
    setError('');
    setBusy('email');
    try {
      const { token } = await login(email.trim(), password);
      await signIn(token);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function runOAuth(provider: 'google' | 'github') {
    setError('');
    setBusy(provider);
    try {
      await loginWithProvider(provider);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, { backgroundColor: c.card }]}>
            <Text style={[styles.title, { color: c.textHeading }]}>Login</Text>

            {error ? <Text style={[styles.error, { color: c.danger }]}>{error}</Text> : null}

            <TextInput
              style={[styles.input, { borderColor: c.border, color: c.textHeading }]}
              placeholder="Email"
              placeholderTextColor={c.text}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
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
              style={[styles.primary, { backgroundColor: c.btn, borderColor: c.border }]}
              disabled={busy !== null}
              onPress={runLogin}>
              {busy === 'email' ? (
                <ActivityIndicator color={c.textHeading} />
              ) : (
                <Text style={[styles.primaryText, { color: c.textHeading }]}>Login</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={[styles.line, { backgroundColor: c.borderSoft }]} />
              <Text style={[styles.dividerText, { color: c.text }]}>ou</Text>
              <View style={[styles.line, { backgroundColor: c.borderSoft }]} />
            </View>

            <Pressable
              style={[styles.social, { backgroundColor: c.google }]}
              disabled={busy !== null}
              onPress={() => runOAuth('google')}>
              {busy === 'google' ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.socialText}>Continuer avec Google</Text>
              )}
            </Pressable>

            <Pressable
              style={[styles.social, { backgroundColor: c.github }]}
              disabled={busy !== null}
              onPress={() => runOAuth('github')}>
              {busy === 'github' ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.socialText}>Continuer avec GitHub</Text>
              )}
            </Pressable>

            <Pressable onPress={() => router.push('/register')}>
              <Text style={[styles.link, { color: c.textHeading }]}>Pas de compte ? Register</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/server')}>
              <Text style={[styles.linkMuted, { color: c.text }]}>Server settings</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    borderRadius: 16,
    padding: 28,
    gap: 18,
  },
  title: { fontSize: 30, fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  error: { fontSize: 14, textAlign: 'center' },
  input: {
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  primary: {
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: { fontSize: 18, fontWeight: '600' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: 1 },
  dividerText: { fontSize: 14 },
  social: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  socialText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  link: { textAlign: 'center', marginTop: 6, fontSize: 15 },
  linkMuted: { textAlign: 'center', fontSize: 13 },
});
