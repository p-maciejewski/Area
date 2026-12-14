// Auth state + route guard. Loads the server address and token once, then redirects:
// no token -> /login, token while on an auth screen -> /(tabs).
import { useRootNavigationState, useRouter, useSegments } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { clearToken, getToken, loadServerUrl, saveToken } from './api';

type AuthState = {
  token: string | null;
  ready: boolean;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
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
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      // Apply the saved server address before any request can run
      await loadServerUrl();
      const stored = await getToken();
      setToken(stored);
      setReady(true);
    })();
  }, []);

  const signIn = async (value: string) => {
    await saveToken(value);
    setToken(value);
  };

  const signOut = async () => {
    await clearToken();
    setToken(null);
  };

  useProtectedRoute(token, ready);

  return (
    <AuthContext.Provider value={{ token, ready, signIn, signOut }}>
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
