// Auth state + route guard. Loads the server address and token once, then redirects:
// no token -> /login, token while on an auth screen -> /(tabs).
import { useRootNavigationState, useRouter, useSegments } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { ApiError, clearToken, getMe, getToken, loadServerUrl, logout, saveToken, type User } from './api';
import { usePreferences } from './preferences';

type AuthState = {
  token: string | null;
  // Null until the server answered
  user: User | null;
  setUser: (user: User) => void;
  ready: boolean;
  signIn: (token: string) => Promise<void>;
  // Forgets the token on the phone, for one that the server refuses
  signOut: () => Promise<void>;
  // The user leaves: the server deletes the token too
  logOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

// Screens reachable without being logged in.
const PUBLIC_SCREENS = ['login', 'register', 'server', 'auth'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const { applyPreferences } = usePreferences();

  useEffect(() => {
    (async () => {
      // Apply the saved server address before any request can run
      await loadServerUrl();
      const stored = await getToken();
      setToken(stored);
      setReady(true);
    })();
  }, []);

  const signIn = useCallback(async (value: string) => {
    await saveToken(value);
    setToken(value);
  }, []);

  const signOut = useCallback(async () => {
    await clearToken();
    setToken(null);
    setUser(null);
  }, []);

  const logOut = useCallback(async () => {
    if (token) {
      // Not awaited: the user leaves at once, even when the server does not answer
      logout(token).catch(() => {});
    }
    await signOut();
  }, [token, signOut]);

  // Load the account at start and after a login, and apply the preferences it holds
  useEffect(() => {
    if (!token) {
      return;
    }
    let current = true;
    getMe(token)
      .then((account) => {
        if (current) {
          setUser(account);
          applyPreferences(account);
        }
      })
      .catch((error: unknown) => {
        // Without network, the app keeps the preferences saved on the phone
        if (current && error instanceof ApiError && error.status === 401) {
          void signOut();
        }
      });
    return () => {
      current = false;
    };
  }, [token, applyPreferences, signOut]);

  useProtectedRoute(token, ready);

  return (
    <AuthContext.Provider value={{ token, user, setUser, ready, signIn, signOut, logOut }}>
      {children}
    </AuthContext.Provider>
  );
}

function useProtectedRoute(token: string | null, ready: boolean) {
  const segments = useSegments();
  const router = useRouter();
  const navigationState = useRootNavigationState();

  useEffect(() => {
    if (!ready || !navigationState?.key) {
      return;
    }
    const onPublicScreen = PUBLIC_SCREENS.includes(segments[0]);
    if (!token && !onPublicScreen) {
      router.replace('/login');
    } else if (token && (segments[0] === 'login' || segments[0] === 'register')) {
      router.replace('/');
    }
  }, [token, ready, segments, router, navigationState?.key]);
}
