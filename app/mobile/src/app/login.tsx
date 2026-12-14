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
      await signIn(token); // the route guard then redirects to the tabs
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
      // Opens the provider page; the /auth/callback route finishes sign-in.
      await loginWithProvider(provider);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(null);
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
            <Text style={[styles.subtitle, { color: c.text }]}>Log in to your account</Text>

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
              placeholder="Password"
              placeholderTextColor={c.text}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            <Pressable
              style={[styles.primary, { backgroundColor: c.accent }]}
              disabled={busy !== null}
              onPress={runLogin}>
              {busy === 'email' ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Log in</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={[styles.line, { backgroundColor: c.border }]} />
              <Text style={[styles.dividerText, { color: c.text }]}>or</Text>
              <View style={[styles.line, { backgroundColor: c.border }]} />
            </View>

            <Pressable
              style={[styles.social, { borderColor: c.border }]}
              disabled={busy !== null}
              onPress={() => runOAuth('google')}>
              {busy === 'google' ? (
                <ActivityIndicator color={c.textHeading} />
              ) : (
                <Text style={[styles.socialText, { color: c.textHeading }]}>
                  Continue with Google
                </Text>
              )}
            </Pressable>

            <Pressable
              style={[styles.social, { borderColor: c.border }]}
              disabled={busy !== null}
              onPress={() => runOAuth('github')}>
              {busy === 'github' ? (
                <ActivityIndicator color={c.textHeading} />
              ) : (
                <Text style={[styles.socialText, { color: c.textHeading }]}>
                  Continue with GitHub
                </Text>
              )}
            </Pressable>

            <Pressable onPress={() => router.push('/register')}>
              <Text style={[styles.link, { color: c.accent }]}>No account yet? Sign up</Text>
            </Pressable>

            <Pressable onPress={() => router.push('/server')}>
              <Text style={[styles.link, { color: c.text }]}>Server settings</Text>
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
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  line: { flex: 1, height: 1 },
  dividerText: { fontSize: 14 },
  social: { borderWidth: 1, borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
  socialText: { fontSize: 16, fontWeight: '500' },
  link: { textAlign: 'center', marginTop: 8, fontSize: 15 },
});
