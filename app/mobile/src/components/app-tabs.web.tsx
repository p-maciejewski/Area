// Same bar as app-tabs.tsx for the browser, where the native one does not exist.
import { Image } from 'expo-image';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet } from 'react-native';

import { useAuthColors } from '@/components/form';
import { tabIcons } from '@/components/tab-icons';
import { usePreferences } from '@/lib/preferences';

function TabButton({ icon, isFocused, ...props }: TabTriggerSlotProps & { icon: keyof typeof tabIcons }) {
  const { t } = usePreferences();
  const c = useAuthColors();
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={t(icon)}
      aria-selected={Boolean(isFocused)}
      style={styles.button}>
      <Image
        source={tabIcons[icon][isFocused ? 'selected' : 'default']}
        tintColor={isFocused ? c.textHeading : c.text}
        style={styles.icon}
      />
    </Pressable>
  );
}

export default function AppTabs() {
  const c = useAuthColors();
  return (
    <Tabs style={styles.screen}>
      <TabSlot style={styles.screen} />
      <TabList style={{ backgroundColor: c.surface }}>
        <TabTrigger name="index" href="/" asChild>
          <TabButton icon="home" />
        </TabTrigger>
        <TabTrigger name="workflows" href="/workflows" asChild>
          <TabButton icon="workflows" />
        </TabTrigger>
        <TabTrigger name="settings" href="/settings" asChild>
          <TabButton icon="settings" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  button: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 24, height: 24 },
});
