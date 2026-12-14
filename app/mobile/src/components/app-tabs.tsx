import { NativeTabs } from 'expo-router/native-tabs';

// Dark tab bar matching the web palette (bg #1b1b1b, white labels).
export default function AppTabs() {
  return (
    <NativeTabs
      backgroundColor="rgb(27,27,27)"
      indicatorColor="rgb(60,60,60)"
      labelStyle={{ selected: { color: '#ffffff' } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/explore.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
