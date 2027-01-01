// Username, email and password, one line each. The server asks for the current password before a
// sensitive change.
import { useState } from 'react';

import { EditableRow, Field, Message, SubmitButton } from '@/components/form';
import { changeEmail, changePassword, updateSettings, type User } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { errorText } from '@/lib/i18n';
import { usePreferences } from '@/lib/preferences';

type Result = { text: string; error: boolean };

// A line that opens, sends one request at a time, and closes when it succeeds
function useEditableRow() {
  const { t, language } = usePreferences();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  function toggle() {
    setOpen(!open);
    setResult(null);
  }

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setResult(null);
    try {
      setResult({ text: await action(), error: false });
      setOpen(false);
    } catch (error) {
      setResult({ text: errorText(error, t, language), error: true });
    } finally {
      setBusy(false);
    }
  }

  return { open, toggle, busy, run, message: result ? <Message {...result} /> : null };
}

function UsernameRow({ token, user }: { token: string; user: User }) {
  const { t } = usePreferences();
  const { setUser } = useAuth();
  const { open, toggle, busy, run, message } = useEditableRow();
  const [username, setUsername] = useState(user.username);

  return (
    <EditableRow
      label={t('username')}
      value={user.username}
      open={open}
      onToggle={() => {
        setUsername(user.username);
        toggle();
      }}
      message={message}>
      <Field label={t('newUsername')} autoComplete="username" value={username} onChangeText={setUsername} />
      <SubmitButton
        label={t('changeUsername')}
        busy={busy}
        disabled={!username.trim() || username.trim() === user.username}
        onPress={() =>
          run(async () => {
            setUser(await updateSettings(token, { username: username.trim() }));
            return t('usernameChanged');
          })
        }
      />
    </EditableRow>
  );
}

function EmailRow({ token, user }: { token: string; user: User }) {
  const { t } = usePreferences();
  const { open, toggle, busy, run, message } = useEditableRow();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function clear() {
    setEmail('');
    setPassword('');
  }

  return (
    <EditableRow
      label={t('email')}
      value={user.email}
      open={open}
      onToggle={() => {
        clear();
        toggle();
      }}
      message={message}>
      <Field
        label={t('newEmail')}
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Field label={t('currentPassword')} secureTextEntry value={password} onChangeText={setPassword} />
      <SubmitButton
        label={t('sendLink')}
        busy={busy}
        disabled={!email.trim() || !password}
        onPress={() =>
          run(async () => {
            await changeEmail(token, email.trim(), password);
            clear();
            return t('emailSent', { email: email.trim() });
          })
        }
      />
    </EditableRow>
  );
}

function PasswordRow({ token }: { token: string }) {
  const { t } = usePreferences();
  const { signIn } = useAuth();
  const { open, toggle, busy, run, message } = useEditableRow();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');

  function clear() {
    setCurrent('');
    setNext('');
  }

  return (
    <EditableRow
      label={t('password')}
      open={open}
      onToggle={() => {
        clear();
        toggle();
      }}
      message={message}>
      <Field label={t('currentPassword')} secureTextEntry value={current} onChangeText={setCurrent} />
      <Field
        label={t('newPassword')}
        autoComplete="new-password"
        secureTextEntry
        value={next}
        onChangeText={setNext}
      />
      <SubmitButton
        label={t('changePassword')}
        busy={busy}
        disabled={!current || !next}
        onPress={() =>
          run(async () => {
            const answer = await changePassword(token, current, next);
            // The server revoked the token in use: keep the new one, or the next request logs out
            await signIn(answer.token);
            clear();
            return t('passwordChanged');
          })
        }
      />
    </EditableRow>
  );
}

export function AccountSettings() {
  const { t } = usePreferences();
  const { token, user } = useAuth();

  if (!token || !user) {
    return <Message text={t('accountLoading')} />;
  }
  return (
    <>
      <UsernameRow token={token} user={user} />
      {user.has_password ? (
        <>
          <EmailRow token={token} user={user} />
          <PasswordRow token={token} />
        </>
      ) : (
        <Message text={t('noPassword', { email: user.email })} />
      )}
    </>
  );
}
