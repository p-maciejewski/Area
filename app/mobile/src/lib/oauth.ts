// Starts the OAuth flows. The provider sends the code to the web client, which forwards it to
// mobile://..., an address the app handles as a route (app/auth/callback.tsx and
// app/services/callback/[service].tsx) to finish the exchange.
// Needs the built app: Expo Go does not open mobile://.
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';

import { oauthAuthorize, subscriptionAuthorize } from './api';

WebBrowser.maybeCompleteAuthSession();

const PROVIDER_KEY = 'area.oauth.provider';

export async function loginWithProvider(provider: 'google' | 'github'): Promise<void> {
  // mobile://auth/callback in the built app
  const redirectUri = Linking.createURL('auth/callback');
  // Remember which provider so the callback route knows how to finish.
  await SecureStore.setItemAsync(PROVIDER_KEY, provider);

  const { authorization_url } = await oauthAuthorize(provider, redirectUri);
  // Open the provider page; the redirect is handled by the callback route.
  await WebBrowser.openAuthSessionAsync(authorization_url, redirectUri);
}

// Ends when the browser is closed, with or without an authorization
export async function connectService(token: string, service: string): Promise<void> {
  const redirectUri = Linking.createURL(`services/callback/${service}`);
  const { authorization_url } = await subscriptionAuthorize(token, service, redirectUri);
  await WebBrowser.openAuthSessionAsync(authorization_url, redirectUri);
}

export async function consumeProvider(): Promise<'google' | 'github' | null> {
  const stored = await SecureStore.getItemAsync(PROVIDER_KEY);
  return stored === 'google' || stored === 'github' ? stored : null;
}
