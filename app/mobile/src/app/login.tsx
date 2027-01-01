import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/text';
import { AuthColors, TitleFont } from '@/constants/theme';
import { login } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { errorText } from '@/lib/i18n';
import { loginWithProvider } from '@/lib/oauth';
import { usePreferences } from '@/lib/preferences';

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { t, language } = usePreferences();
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
      setError(errorText(e, t, language));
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
      setError(errorText(e, t, language));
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
            <Text style={[styles.subtitle, { color: c.text }]}>{t('loginSubtitle')}</Text>

            {error ? <Text accessibilityRole="alert" style={[styles.error, { color: c.danger }]}>{error}</Text> : null}

            <TextInput
              style={[styles.input, { borderColor: c.control, color: c.textHeading }]}
              accessibilityLabel={t('email')}
              placeholder={t('email')}
              placeholderTextColor={c.text}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={[styles.input, { borderColor: c.control, color: c.textHeading }]}
              accessibilityLabel={t('password')}
              placeholder={t('password')}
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
                <ActivityIndicator color={c.onAccent} />
              ) : (
                <Text style={[styles.primaryText, { color: c.onAccent }]}>{t('logIn')}</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={[styles.line, { backgroundColor: c.border }]} />
              <Text style={[styles.dividerText, { color: c.text }]}>{t('or')}</Text>
              <View style={[styles.line, { backgroundColor: c.border }]} />
            </View>

            <Pressable
              style={[styles.social, { borderColor: c.control }]}
              disabled={busy !== null}
              onPress={() => runOAuth('google')}>
              {busy === 'google' ? (
                <ActivityIndicator color={c.textHeading} />
              ) : (
                <Text style={[styles.socialText, { color: c.textHeading }]}>
                  {t('continueWith', { provider: 'Google' })}
                </Text>
              )}
            </Pressable>

            <Pressable
              style={[styles.social, { borderColor: c.control }]}
              disabled={busy !== null}
              onPress={() => runOAuth('github')}>
              {busy === 'github' ? (
                <ActivityIndicator color={c.textHeading} />
              ) : (
                <Text style={[styles.socialText, { color: c.textHeading }]}>
                  {t('continueWith', { provider: 'GitHub' })}
                </Text>
              )}
            </Pressable>

            <Pressable onPress={() => router.push('/register')}>
              <Text style={[styles.link, { color: c.accent }]}>{t('noAccount')}</Text>
            </Pressable>

            <Pressable onPress={() => router.push('/server')}>
              <Text style={[styles.link, { color: c.text }]}>{t('serverSettings')}</Text>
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
  brand: { fontFamily: TitleFont, fontSize: 34, textAlign: 'center', letterSpacing: 1 },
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
  primaryText: { fontSize: 16, fontWeight: '600' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  line: { flex: 1, height: 1 },
  dividerText: { fontSize: 14 },
  social: { borderWidth: 1, borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
  socialText: { fontSize: 16, fontWeight: '500' },
  link: { textAlign: 'center', marginTop: 8, fontSize: 15 },
});
