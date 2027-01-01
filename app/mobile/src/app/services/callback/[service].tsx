import { useLocalSearchParams, useRouter } from 'expo-router';

import { OAuthCallback } from '@/components/oauth-callback';
import { serviceName } from '@/components/services-settings';
import { subscriptionCallback } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usePreferences } from '@/lib/preferences';

export default function ServiceCallbackScreen() {
  const router = useRouter();
  const { token } = useAuth();
  const { t } = usePreferences();
  const { service } = useLocalSearchParams<{ service: string }>();

  // The token is read from the phone when the link starts the app
  if (!token) {
    return null;
  }

  return (
    <OAuthCallback
      waiting={t('connecting', { service: serviceName(service) })}
      backLabel={t('backToSettings')}
      onBack={() => router.dismissTo('/settings')}
      finish={async (code, state) => {
        await subscriptionCallback(token, service, code, state);
        router.dismissTo('/settings');
      }}
    />
  );
}
