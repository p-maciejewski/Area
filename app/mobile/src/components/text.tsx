// Text and TextInput that follow the text size chosen in the settings.
// Use them instead of the ones of React Native, or the text keeps a fixed size.
import {
  Text as NativeText,
  TextInput as NativeTextInput,
  StyleSheet,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';

import { usePreferences } from '@/lib/preferences';

const DEFAULT_FONT_SIZE = 14;

function scaled(style: TextProps['style'], scale: number): TextStyle {
  const { fontSize = DEFAULT_FONT_SIZE, lineHeight } = StyleSheet.flatten(style) ?? {};
  return {
    fontSize: fontSize * scale,
    ...(typeof lineHeight === 'number' ? { lineHeight: lineHeight * scale } : {}),
  };
}

export function Text({ style, ...props }: TextProps) {
  const { scale } = usePreferences();
  return <NativeText {...props} style={[style, scaled(style, scale)]} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  const { scale } = usePreferences();
  return <NativeTextInput {...props} style={[style, scaled(style, scale)]} />;
}
