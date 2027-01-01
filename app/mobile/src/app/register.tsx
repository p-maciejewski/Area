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
import { register } from '@/lib/api';
import { errorText } from '@/lib/i18n';
import { usePreferences } from '@/lib/preferences';

export default function RegisterScreen() {
  const router = useRouter();
  const { t, language } = usePreferences();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  // Address that received the confirmation link, once the account is created
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);

  async function runRegister() {
    setError('');
    setBusy(true);
    try {
      const account = await register(email.trim(), username.trim(), password);
      setSentTo(account.email);
    } catch (e) {
      setError(errorText(e, t, language));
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
            <Text style={[styles.subtitle, { color: c.text }]}>{t('registerSubtitle')}</Text>

            {error ? <Text accessibilityRole="alert" style={[styles.error, { color: c.danger }]}>{error}</Text> : null}

            {sentTo ? (
              <Text accessibilityLiveRegion="polite" style={[styles.subtitle, { color: c.textHeading }]}>
                {t('checkEmails', { email: sentTo })}
              </Text>
            ) : (
              <>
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
                  accessibilityLabel={t('username')}
                  placeholder={t('username')}
                  placeholderTextColor={c.text}
                  autoCapitalize="none"
                  value={username}
                  onChangeText={setUsername}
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
                  disabled={busy}
                  onPress={runRegister}>
                  {busy ? (
                    <ActivityIndicator color={c.onAccent} />
                  ) : (
                    <Text style={[styles.primaryText, { color: c.onAccent }]}>{t('signUp')}</Text>
                  )}
                </Pressable>
              </>
            )}

            <Pressable onPress={() => router.replace('/login')}>
              <Text style={[styles.link, { color: c.accent }]}>{sentTo ? t('backToLogin') : t('haveAccount')}</Text>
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
  link: { textAlign: 'center', marginTop: 8, fontSize: 15 },
});
