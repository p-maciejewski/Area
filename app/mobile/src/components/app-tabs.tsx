import { NativeTabs } from 'expo-router/native-tabs';

import { useAuthColors } from '@/components/form';
import { tabIcons } from '@/components/tab-icons';
import { usePreferences } from '@/lib/preferences';

const TABS = [
  { name: 'index', text: 'home' },
  { name: 'workflows', text: 'workflows' },
  { name: 'settings', text: 'settings' },
] as const;

// Icons only. The hidden labels are still read by screen readers.
export default function AppTabs() {
  const { t } = usePreferences();
  const c = useAuthColors();

  return (
    <NativeTabs
      backgroundColor={c.surface}
      iconColor={{ default: c.text, selected: c.textHeading }}
      rippleColor={c.border}
      labelVisibilityMode="unlabeled"
      disableIndicator>
      {TABS.map(({ name, text }) => (
        <NativeTabs.Trigger key={name} name={name}>
          <NativeTabs.Trigger.Label hidden>{t(text)}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={tabIcons[text]} renderingMode="template" />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
