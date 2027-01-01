// The services the user can connect, one line each. The list comes from the node types of the
// server: a service appears here as soon as one of its nodes needs the account of the user.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { EditableRow, Message, SubmitButton, useAuthColors } from '@/components/form';
import { Text } from '@/components/text';
import { deleteSubscription, listNodeTypes, listSubscriptions } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { errorText } from '@/lib/i18n';
import { connectService } from '@/lib/oauth';
import { usePreferences } from '@/lib/preferences';

type Service = { id: string; connected: boolean };
type Result = { text: string; error: boolean };

// Names that are not their id with a capital letter
const NAMES: Record<string, string> = { github: 'GitHub' };

export function serviceName(id: string) {
  return NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

function ServiceRow({ token, service, onChange }: { token: string; service: Service; onChange: () => Promise<void> }) {
  const { t, language } = usePreferences();
  const c = useAuthColors();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const { id, connected } = service;
  const name = serviceName(id);

  async function submit() {
    setBusy(true);
    setResult(null);
    try {
      if (connected) {
        await deleteSubscription(token, id);
        setResult({ text: t('disconnectedName', { service: name }), error: false });
      } else {
        // The callback screen ends the connection
        await connectService(token, id);
      }
      setOpen(false);
      await onChange();
    } catch (error) {
      setResult({ text: errorText(error, t, language), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <EditableRow
      label={name}
      value={t(connected ? 'connected' : 'notConnected')}
      action={t(connected ? 'disconnect' : 'connect')}
      open={open}
      onToggle={() => {
        setOpen(!open);
        setResult(null);
      }}
      message={result && !(connected && !result.error) ? <Message {...result} /> : null}>
      <Text style={{ fontSize: 15, lineHeight: 21, color: c.text }}>
        {t(connected ? 'disconnectHint' : 'connectHint', { service: name })}
      </Text>
      <SubmitButton
        label={t(connected ? 'disconnectName' : 'connectName', { service: name })}
        look={connected ? 'quiet' : 'main'}
        busy={busy}
        onPress={submit}
      />
    </EditableRow>
  );
}

export function ServicesSettings() {
  const { token } = useAuth();
  const { t, language } = usePreferences();
  const c = useAuthColors();
  const [services, setServices] = useState<Service[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    try {
      const [nodeTypes, subscriptions] = await Promise.all([listNodeTypes(token), listSubscriptions(token)]);
      const connected = subscriptions.map((subscription) => subscription.service);
      const needed = nodeTypes.filter((node) => node.needs_subscription).map((node) => node.service);
      setServices(
        [...new Set([...needed, ...connected])].sort().map((id) => ({ id, connected: connected.includes(id) })),
      );
      setError('');
    } catch (err) {
      setError(errorText(err, t, language));
    }
  }, [token, t, language]);

  // Also runs on the way back from the callback screen
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!token) {
    return null;
  }
  return (
    <>
      {error ? <Message error text={error} /> : null}
      {!services && !error ? <ActivityIndicator color={c.accent} /> : null}
      {services?.map((service) => (
        <ServiceRow key={service.id} token={token} service={service} onChange={load} />
      ))}
      {services?.length === 0 ? <Message text={t('noService')} /> : null}
    </>
  );
}
