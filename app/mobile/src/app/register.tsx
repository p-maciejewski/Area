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
import { ApiError, register } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function RegisterScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function runRegister() {
    setError('');
    if (password !== confirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      const { token } = await register(email.trim(), username.trim(), password);
      await signIn(token);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, { backgroundColor: c.card }]}>
            <Text style={[styles.title, { color: c.textHeading }]}>Register</Text>

            {error ? <Text style={[styles.error, { color: c.danger }]}>{error}</Text> : null}

            <TextInput
              style={[styles.input, { borderColor: c.border, color: c.textHeading }]}
              placeholder="Name"
              placeholderTextColor={c.text}
              autoCapitalize="none"
              value={username}
              onChangeText={setUsername}
            />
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
            <TextInput
              style={[styles.input, { borderColor: c.border, color: c.textHeading }]}
              placeholder="Confirm password"
              placeholderTextColor={c.text}
              secureTextEntry
              value={confirm}
              onChangeText={setConfirm}
            />

            <Pressable
              style={[styles.primary, { backgroundColor: c.btn, borderColor: c.border }]}
              disabled={busy}
              onPress={runRegister}>
              {busy ? (
                <ActivityIndicator color={c.textHeading} />
              ) : (
                <Text style={[styles.primaryText, { color: c.textHeading }]}>Register</Text>
              )}
            </Pressable>

            <Pressable onPress={() => router.replace('/login')}>
              <Text style={[styles.link, { color: c.textHeading }]}>Déjà un compte ? Login</Text>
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
  card: { width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: 16, padding: 28, gap: 18 },
  title: { fontSize: 30, fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  error: { fontSize: 14, textAlign: 'center' },
  input: { borderWidth: 2, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16 },
  primary: { borderWidth: 1, borderRadius: 16, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  primaryText: { fontSize: 18, fontWeight: '600' },
  link: { textAlign: 'center', marginTop: 6, fontSize: 15 },
});
