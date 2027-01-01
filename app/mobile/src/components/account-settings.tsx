// Username, email, password, export and deletion, one line each. The server asks for the current password before a
// sensitive change.
import { useState } from 'react';

import { EditableRow, Field, Message, SubmitButton, useAuthColors } from '@/components/form';
import { Text } from '@/components/text';
import { changeEmail, changePassword, deleteAccount, updateSettings, type User } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { saveExport } from '@/lib/export';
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

  // `action` returns the message to show, or null when the user gave up: the line stays open
  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setResult(null);
    try {
      const text = await action();
      if (text !== null) {
        setResult({ text, error: false });
        setOpen(false);
      }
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

function Hint({ children }: { children: string }) {
  const c = useAuthColors();
  return <Text style={{ fontSize: 15, lineHeight: 21, color: c.text }}>{children}</Text>;
}

function ExportRow({ token }: { token: string }) {
  const { t } = usePreferences();
  const { open, toggle, busy, run, message } = useEditableRow();

  return (
    <EditableRow label={t('myData')} action={t('export')} open={open} onToggle={toggle} message={message}>
      <Hint>{t('exportHint')}</Hint>
      <SubmitButton
        label={t('chooseFolder')}
        busy={busy}
        onPress={() =>
          run(async () => {
            let saved: boolean;
            try {
              saved = await saveExport(token);
            } catch {
              // The system describes its errors in English, with technical details
              throw new Error(t('exportFailed'));
            }
            return saved ? t('exported') : null;
          })
        }
      />
    </EditableRow>
  );
}

function DeleteRow({ token, user }: { token: string; user: User }) {
  const { t } = usePreferences();
  const { signOut } = useAuth();
  const { open, toggle, busy, run, message } = useEditableRow();
  const [confirmation, setConfirmation] = useState('');

  return (
    <EditableRow
      label={t('deleteAccount')}
      action={t('delete')}
      open={open}
      onToggle={() => {
        setConfirmation('');
        toggle();
      }}
      message={message}>
      <Hint>{t('deleteAccountHint')}</Hint>
      {user.has_password ? (
        <Field label={t('currentPassword')} secureTextEntry value={confirmation} onChangeText={setConfirmation} />
      ) : (
        <Field
          label={t('confirmEmail', { email: user.email })}
          keyboardType="email-address"
          value={confirmation}
          onChangeText={setConfirmation}
        />
      )}
      <SubmitButton
        look="danger"
        label={t('deleteForever')}
        busy={busy}
        disabled={!confirmation.trim()}
        onPress={() =>
          run(async () => {
            await deleteAccount(
              token,
              user.has_password ? { password: confirmation } : { email: confirmation.trim() },
            );
            // The token died with the account
            await signOut();
            return null;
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
      <ExportRow token={token} />
      <DeleteRow token={token} user={user} />
    </>
  );
}
