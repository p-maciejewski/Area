import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthColors } from '@/constants/theme';

export default function HomeScreen() {
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={styles.center}>
        <Text style={[styles.hello, { color: c.textHeading }]}>Salut</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hello: { fontSize: 32, fontWeight: '700' },
});
