import { useRouter } from 'expo-router';

import { OAuthCallback } from '@/components/oauth-callback';
import { oauthCallback } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { consumeProvider } from '@/lib/oauth';
import { usePreferences } from '@/lib/preferences';

export default function LoginCallbackScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { t } = usePreferences();

  async function finish(code: string, state: string) {
    const provider = await consumeProvider();
    if (!provider) {
      throw new Error(t('invalidOAuth'));
    }
    const { token } = await oauthCallback(provider, code, state);
    await signIn(token);
    router.replace('/');
  }

  return (
    <OAuthCallback
      waiting={t('signingIn')}
      backLabel={t('backToLogin')}
      onBack={() => router.replace('/login')}
      finish={finish}
    />
  );
}
