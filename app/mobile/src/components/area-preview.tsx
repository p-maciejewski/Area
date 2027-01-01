// A small workflow that shows the chosen theme, text size and language at once.
// Changing a setting sends a pulse from the Action to the REAction, like a real AREA.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useAuthColors } from '@/components/form';
import { Text } from '@/components/text';
import { usePreferences } from '@/lib/preferences';

const MARKER = 14;
const LINE_HEIGHT = 24;

export function AreaPreview() {
  const { theme, text_size, language, scale, t } = usePreferences();
  const c = useAuthColors();
  // Keeps the markers in the middle of the first line, whatever the text size
  const markerTop = { marginTop: (LINE_HEIGHT * scale - MARKER) / 2 };
  const [wire, setWire] = useState(0);
  // 0: the pulse leaves the Action, 1: it reached the REAction
  const progress = useSharedValue(1);
  const choices = `${theme} ${text_size} ${language}`;
  const shown = useRef(choices);

  useEffect(() => {
    if (shown.current === choices) {
      return;
    }
    shown.current = choices;
    progress.set(0);
    // Jumps to the end when the phone asks for reduced motion
    progress.set(withTiming(1, { duration: 650 }));
  }, [choices, progress]);

  const pulse = useAnimatedStyle(() => ({
    opacity: progress.get() < 1 ? 1 : 0,
    transform: [{ translateY: progress.get() * wire }],
  }));
  // The REAction grows when the pulse arrives
  const arrival = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + Math.max(0, 1 - Math.abs(progress.get() - 0.9) / 0.1) * 0.5 }],
  }));

  return (
    <View
      accessible
      accessibilityLabel={`${t('previewAction')}, ${t('previewReaction')}`}
      style={[styles.panel, { backgroundColor: c.surface }]}>
      <View style={styles.step}>
        <View style={styles.rail}>
          <View style={[styles.marker, styles.round, markerTop, { backgroundColor: c.accent }]} />
          <View
            style={[styles.wire, { backgroundColor: c.control }]}
            onLayout={(event) => setWire(event.nativeEvent.layout.height)}
          />
          <Animated.View style={[styles.pulse, { backgroundColor: c.accent }, pulse]} />
        </View>
        <View style={styles.first}>
          <Text style={[styles.sentence, { color: c.textHeading }]}>{t('previewAction')}</Text>
          <Text style={[styles.service, { color: c.text }]}>GitHub</Text>
        </View>
      </View>
      <View style={styles.step}>
        <View style={styles.rail}>
          <Animated.View style={[styles.marker, markerTop, { backgroundColor: c.accent }, arrival]} />
        </View>
        <View style={styles.texts}>
          <Text style={[styles.sentence, { color: c.textHeading }]}>{t('previewReaction')}</Text>
          <Text style={[styles.service, { color: c.text }]}>GitHub</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: 24, paddingVertical: 24 },
  step: { flexDirection: 'row', gap: 16 },
  rail: { width: MARKER, alignItems: 'center' },
  marker: { width: MARKER, height: MARKER },
  // The shapes tell the Action from the REAction without relying on the color
  round: { borderRadius: MARKER / 2 },
  wire: { flex: 1, width: 2, marginTop: 5 },
  pulse: {
    position: 'absolute',
    top: MARKER,
    width: 6,
    height: 12,
    marginTop: -6,
    borderRadius: 3,
  },
  texts: { flex: 1, gap: 2 },
  first: { flex: 1, gap: 2, paddingBottom: 28 },
  sentence: { fontSize: 17, lineHeight: LINE_HEIGHT, fontWeight: '600' },
  service: { fontSize: 14, lineHeight: 20 },
});
