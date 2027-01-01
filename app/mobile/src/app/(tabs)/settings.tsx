import { useState } from 'react';
import { ScrollView, StyleSheet, Text as NativeText, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountSettings } from '@/components/account-settings';
import { AreaPreview } from '@/components/area-preview';
import {
  Choice,
  EditableRow,
  Field,
  Message,
  SectionTitle,
  SubmitButton,
  useAuthColors,
} from '@/components/form';
import { ServicesSettings } from '@/components/services-settings';
import { Text } from '@/components/text';
import { AuthColors, TitleFont } from '@/constants/theme';
import { getDefaultServerUrl, getServerUrl, pingServer, setServerUrl, updateSettings } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { errorText } from '@/lib/i18n';
import { SCALES, usePreferences, type Preferences } from '@/lib/preferences';

// Half of a tile per theme: "system" shows both
function ThemeSample({ themes }: { themes: ('light' | 'dark')[] }) {
  return (
    <View style={styles.sample}>
      {themes.map((theme) => (
        <View key={theme} style={[styles.sampleHalf, { backgroundColor: AuthColors[theme].bg }]}>
          <View style={[styles.sampleLine, { backgroundColor: AuthColors[theme].textHeading }]} />
          <View style={[styles.sampleLine, styles.sampleShort, { backgroundColor: AuthColors[theme].accent }]} />
        </View>
      ))}
    </View>
  );
}

// A letter at the real size, whatever the size in use: hence the Text of React Native
function SizeSample({ size, color }: { size: Preferences['text_size']; color: string }) {
  return (
    <NativeText aria-hidden importantForAccessibility="no" style={{ color, fontSize: 20 * SCALES[size] }}>
      A
    </NativeText>
  );
}

function DisplaySettings() {
  const { theme, text_size, language, t, applyPreferences } = usePreferences();
  const { token, setUser } = useAuth();
  const [error, setError] = useState('');

  // Applied at once, then saved. Put back if the server refuses, so the phone and the account agree.
  async function change(values: Partial<Preferences>) {
    if (!token) {
      return;
    }
    setError('');
    applyPreferences(values);
    try {
      setUser(await updateSettings(token, values));
    } catch (err) {
      applyPreferences({ theme, text_size, language });
      setError(errorText(err, t, language));
    }
  }

  return (
    <View style={styles.choices}>
      <Choice
        label={t('appearance')}
        value={theme}
        options={[
          { value: 'light', label: t('themeLight'), sample: () => <ThemeSample themes={['light']} /> },
          { value: 'dark', label: t('themeDark'), sample: () => <ThemeSample themes={['dark']} /> },
          { value: 'system', label: t('themeSystem'), sample: () => <ThemeSample themes={['light', 'dark']} /> },
        ]}
        onChange={(value) => change({ theme: value })}
      />
      <Choice
        label={t('textSize')}
        value={text_size}
        options={[
          { value: 'small', label: t('sizeSmall'), sample: (color) => <SizeSample size="small" color={color} /> },
          { value: 'medium', label: t('sizeMedium'), sample: (color) => <SizeSample size="medium" color={color} /> },
          { value: 'large', label: t('sizeLarge'), sample: (color) => <SizeSample size="large" color={color} /> },
        ]}
        onChange={(value) => change({ text_size: value })}
      />
      <Choice
        label={t('language')}
        value={language}
        options={[
          { value: 'en', label: 'English' },
          { value: 'fr', label: 'Français' },
        ]}
        onChange={(value) => change({ language: value })}
      />
      {error ? <Message text={error} error /> : null}
    </View>
  );
}

function ServerRow() {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState(getServerUrl());
  const [url, setUrl] = useState(address);
  const [status, setStatus] = useState<null | 'ok' | 'ko' | 'saved'>(null);
  const [testing, setTesting] = useState(false);

  function edit(value: string) {
    setUrl(value);
    setStatus(null);
  }

  async function test() {
    setStatus(null);
    setTesting(true);
    setStatus((await pingServer(url)) ? 'ok' : 'ko');
    setTesting(false);
  }

  async function save() {
    setAddress(await setServerUrl(url));
    setStatus('saved');
    setOpen(false);
  }

  return (
    <EditableRow
      label={t('serverAddress')}
      value={address}
      open={open}
      onToggle={() => {
        edit(address);
        setOpen(!open);
      }}
      message={
        status ? (
          <Message
            text={t(status === 'ok' ? 'serverReachable' : status === 'ko' ? 'serverSilent' : 'serverSaved')}
            error={status === 'ko'}
          />
        ) : null
      }>
      <Field
        label={t('newServerAddress')}
        placeholder={getDefaultServerUrl()}
        keyboardType="url"
        value={url}
        onChangeText={edit}
      />
      <View style={styles.actions}>
        <View style={styles.action}>
          <SubmitButton look="quiet" label={t('testConnection')} busy={testing} onPress={test} />
        </View>
        <View style={styles.action}>
          <SubmitButton label={t('save')} disabled={!url.trim()} onPress={save} />
        </View>
      </View>
      {url === getDefaultServerUrl() ? null : (
        <SubmitButton look="plain" label={t('resetDefault')} onPress={() => edit(getDefaultServerUrl())} />
      )}
    </EditableRow>
  );
}

export default function SettingsTab() {
  const { signOut } = useAuth();
  const { t } = usePreferences();
  const c = useAuthColors();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={[styles.title, { color: c.textHeading }]}>
          {t('settings')}
        </Text>
        <AreaPreview />
        <DisplaySettings />
        <View style={styles.group}>
          <SectionTitle>{t('account')}</SectionTitle>
          <AccountSettings />
        </View>
        <View style={styles.group}>
          <SectionTitle>{t('services')}</SectionTitle>
          <ServicesSettings />
        </View>
        <View style={styles.group}>
          <SectionTitle>{t('connection')}</SectionTitle>
          <ServerRow />
          <View style={styles.logOut}>
            <SubmitButton look="quiet" label={t('logOut')} onPress={signOut} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  // The bottom padding keeps the last button above the tab bar
  page: { paddingTop: 24, paddingBottom: 120 },
  title: { fontFamily: TitleFont, fontSize: 34, lineHeight: 46, paddingHorizontal: 24, marginBottom: 16 },
  choices: { paddingHorizontal: 24, paddingTop: 24, gap: 24 },
  group: { paddingHorizontal: 24, marginTop: 40 },
  logOut: { marginTop: 24 },
  // Wraps under each other when the text is large
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  action: { flexGrow: 1, minWidth: 130 },
  sample: {
    flexDirection: 'row',
    width: 48,
    height: 32,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#80848e',
    overflow: 'hidden',
  },
  sampleHalf: { flex: 1, justifyContent: 'center', gap: 4, paddingHorizontal: 5 },
  sampleLine: { height: 3 },
  sampleShort: { width: '60%' },
});
