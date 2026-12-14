import AppTabs from '@/components/app-tabs';

// The tab bar now lives in its own group so the login/register screens
// can sit above it in the root stack.
export default function TabsLayout() {
  return <AppTabs />;
}
