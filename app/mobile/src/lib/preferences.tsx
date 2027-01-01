// Theme, text size and language. The server keeps them for the account; a copy stays on the
// phone, so the app starts with the right look before the server answers.
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance } from 'react-native';

import { translator, type Language, type Translate } from './i18n';

export type Preferences = {
  theme: 'light' | 'dark' | 'system';
  text_size: 'small' | 'medium' | 'large';
  language: Language;
};

const PREFERENCES_KEY = 'area.preferences';
export const SCALES = { small: 0.875, medium: 1, large: 1.25 };

type PreferencesState = Preferences & {
  // Factor applied to every font size
  scale: number;
  t: Translate;
  // Applies the preferences and remembers them on the phone
  applyPreferences: (values: Partial<Preferences>) => void;
};

const PreferencesContext = createContext<PreferencesState | undefined>(undefined);

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return ctx;
}

// Before the first login, the app follows the language of the phone
function phoneLanguage(): Language {
  return Intl.DateTimeFormat().resolvedOptions().locale.startsWith('fr') ? 'fr' : 'en';
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>(() => ({
    theme: 'system',
    text_size: 'medium',
    language: phoneLanguage(),
  }));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    SecureStore.getItemAsync(PREFERENCES_KEY)
      .then((stored) => {
        if (stored) {
          setPreferences((current) => ({ ...current, ...JSON.parse(stored) }));
        }
      })
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) {
      return;
    }
    // Every useColorScheme() of the app follows this value
    Appearance.setColorScheme(preferences.theme === 'system' ? 'auto' : preferences.theme);
    SecureStore.setItemAsync(PREFERENCES_KEY, JSON.stringify(preferences)).catch(() => undefined);
  }, [preferences, loaded]);

  const applyPreferences = useCallback(
    ({ theme, text_size, language }: Partial<Preferences>) =>
      setPreferences((current) => ({
        theme: theme ?? current.theme,
        text_size: text_size ?? current.text_size,
        language: language ?? current.language,
      })),
    [],
  );

  const value = useMemo(
    () => ({
      ...preferences,
      scale: SCALES[preferences.text_size],
      t: translator(preferences.language),
      applyPreferences,
    }),
    [preferences, applyPreferences],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
