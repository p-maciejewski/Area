// Building blocks of the settings: titles, a choice between a few values, and a line that
// shows a value and opens its form.
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  useColorScheme,
  type TextInputProps,
} from 'react-native';

import { Text, TextInput } from '@/components/text';
import { AuthColors, TitleFont } from '@/constants/theme';
import { usePreferences } from '@/lib/preferences';

export function useAuthColors() {
  return AuthColors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export function SectionTitle({ children }: { children: string }) {
  const c = useAuthColors();
  return (
    <Text accessibilityRole="header" style={[styles.section, { color: c.textHeading }]}>
      {children}
    </Text>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useAuthColors();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: c.text }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={c.text}
        style={[styles.input, { backgroundColor: c.bg, borderColor: c.control, color: c.textHeading }]}
        {...props}
      />
    </View>
  );
}

export function SubmitButton(props: {
  label: string;
  busy?: boolean;
  disabled?: boolean;
  // `quiet`: a second action next to the main one, `plain`: a third one, without outline,
  // `danger`: an action that cannot be undone
  look?: 'main' | 'quiet' | 'plain' | 'danger';
  onPress: () => void;
}) {
  const c = useAuthColors();
  const busy = Boolean(props.busy);
  const blocked = busy || Boolean(props.disabled);
  const look = props.look ?? 'main';
  const color = { main: c.onAccent, quiet: c.textHeading, plain: c.accent, danger: c.danger }[look];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: blocked, busy }}
      disabled={blocked}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.button,
        look === 'main' && { borderColor: c.accent, backgroundColor: c.accent },
        look === 'quiet' && { borderColor: c.control },
        look === 'danger' && { borderColor: c.danger },
        props.disabled && !busy && styles.blocked,
        pressed && styles.pressed,
      ]}>
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text style={[styles.buttonText, { color }]}>{props.label}</Text>
      )}
    </Pressable>
  );
}

// Result of an action, read aloud by screen readers when it appears
export function Message({ text, error = false }: { text: string; error?: boolean }) {
  const c = useAuthColors();
  return (
    <Text
      accessibilityRole={error ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.message, { color: error ? c.danger : c.textHeading }]}>
      {text}
    </Text>
  );
}

// One bar cut in a cell per value. `sample` shows the effect of the value above its name.
export function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; label: string; sample?: (color: string) => ReactNode }[];
  onChange: (value: T) => void;
}) {
  const c = useAuthColors();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: c.textHeading }]}>{props.label}</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={props.label}
        style={[styles.bar, { borderColor: c.control }]}>
        {props.options.map((option, index) => {
          const checked = option.value === props.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked }}
              aria-checked={checked}
              onPress={() => props.onChange(option.value)}
              style={[
                styles.cell,
                // Names on one line when the samples have different heights
                { justifyContent: option.sample ? 'flex-end' : 'center' },
                index > 0 && { borderLeftWidth: 1, borderLeftColor: c.control },
                checked && { backgroundColor: c.accent },
              ]}>
              {option.sample?.(checked ? c.onAccent : c.textHeading)}
              <Text
                style={[
                  styles.cellText,
                  checked ? { color: c.onAccent, fontWeight: '700' } : { color: c.textHeading },
                ]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// A setting with its value. Its form opens under it, and `message` stays once the form is closed.
export function EditableRow(props: {
  label: string;
  value?: string;
  // Text that opens the form, "Change" by default
  action?: string;
  open: boolean;
  onToggle: () => void;
  message?: ReactNode;
  children: ReactNode;
}) {
  const c = useAuthColors();
  const { t } = usePreferences();
  return (
    <View style={[styles.row, { borderBottomColor: c.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.value ? `${props.label}, ${props.value}` : props.label}
        accessibilityState={{ expanded: props.open }}
        aria-expanded={props.open}
        onPress={props.onToggle}
        style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}>
        <View style={styles.rowTexts}>
          <Text style={[styles.rowLabel, { color: c.textHeading }]}>{props.label}</Text>
          {props.value ? <Text style={[styles.rowValue, { color: c.text }]}>{props.value}</Text> : null}
        </View>
        <Text style={[styles.rowAction, { color: c.accent }]}>
          {props.open ? t('cancel') : (props.action ?? t('change'))}
        </Text>
      </Pressable>
      {props.open ? <View style={styles.rowForm}>{props.children}</View> : null}
      {props.message ? <View style={styles.rowMessage}>{props.message}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: TitleFont, fontSize: 22, lineHeight: 30 },
  field: { gap: 8 },
  label: { fontSize: 15, lineHeight: 20 },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  button: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blocked: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  message: { fontSize: 15, lineHeight: 21 },
  bar: { flexDirection: 'row', borderWidth: 1, borderRadius: 6, overflow: 'hidden' },
  cell: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 6,
    paddingVertical: 10,
    gap: 8,
    alignItems: 'center',
  },
  cellText: { fontSize: 15, textAlign: 'center' },
  row: { borderBottomWidth: 1 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 64, paddingVertical: 12 },
  rowTexts: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 16, lineHeight: 22 },
  rowValue: { fontSize: 14, lineHeight: 20 },
  rowAction: { fontSize: 15, fontWeight: '600' },
  rowForm: { gap: 14, paddingTop: 4, paddingBottom: 20 },
  rowMessage: { paddingBottom: 16 },
});
