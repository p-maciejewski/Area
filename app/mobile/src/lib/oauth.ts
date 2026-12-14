// Starts the OAuth login. The provider redirects to mobile:///auth/callback,
// which the app handles as a route (app/auth/callback.tsx) to finish the exchange.
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';

import { oauthAuthorize } from './api';

WebBrowser.maybeCompleteAuthSession();

const PROVIDER_KEY = 'area.oauth.provider';

export async function loginWithProvider(provider: 'google' | 'github'): Promise<void> {
  // Deep link back into the app. In a real build this is mobile:///auth/callback.
  const redirectUri = Linking.createURL('auth/callback');
  // Remember which provider so the callback route knows how to finish.
  await SecureStore.setItemAsync(PROVIDER_KEY, provider);

  const { authorization_url } = await oauthAuthorize(provider, redirectUri);
  // Open the provider page; the redirect is handled by the callback route.
  await WebBrowser.openAuthSessionAsync(authorization_url, redirectUri);
}

export async function consumeProvider(): Promise<'google' | 'github' | null> {
  const stored = await SecureStore.getItemAsync(PROVIDER_KEY);
  return stored === 'google' || stored === 'github' ? stored : null;
}
