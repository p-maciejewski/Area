import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthColors } from '@/constants/theme';
import { ApiError, listWorkflows, setWorkflowEnabled, type Workflow } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function HomeScreen() {
  const { signOut } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await listWorkflows();
      setWorkflows(data);
    } catch (e) {
      // An expired/invalid token means we should go back to login.
      if (e instanceof ApiError && e.message.includes('401')) {
        await signOut();
        return;
      }
      setError(e instanceof ApiError ? e.message : String(e));
    }
  }, [signOut]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function toggle(workflow: Workflow) {
    const next = !workflow.enabled;
    setPending(workflow.id);
    // Optimistic update
    setWorkflows((list) => list.map((w) => (w.id === workflow.id ? { ...w, enabled: next } : w)));
    try {
      await setWorkflowEnabled(workflow.id, next);
    } catch (e) {
      // Revert on failure
      setWorkflows((list) => list.map((w) => (w.id === workflow.id ? { ...w, enabled: !next } : w)));
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setPending(null);
    }
  }

  function renderItem({ item }: { item: Workflow }) {
    return (
      <View style={[styles.row, { backgroundColor: c.card }]}>
        <View style={styles.rowText}>
          <Text style={[styles.name, { color: c.textHeading }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.state, { color: item.enabled ? '#4ade80' : c.text }]}>
            {item.enabled ? 'Enabled' : 'Disabled'}
          </Text>
        </View>
        <Switch
          value={item.enabled}
          disabled={pending === item.id}
          onValueChange={() => toggle(item)}
          trackColor={{ false: 'rgb(60,60,60)', true: '#4285F4' }}
          thumbColor="#ffffff"
        />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: c.textHeading }]}>My workflows</Text>
      </View>

      {error ? <Text style={[styles.error, { color: c.danger }]}>{error}</Text> : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={c.textHeading} />
        </View>
      ) : (
        <FlatList
          data={workflows}
          keyExtractor={(w) => String(w.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textHeading} />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={[styles.empty, { color: c.text }]}>No workflow yet.</Text>
              <Pressable onPress={onRefresh}>
                <Text style={[styles.refresh, { color: c.textHeading }]}>Refresh</Text>
              </Pressable>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '700' },
  error: { paddingHorizontal: 20, paddingVertical: 8, fontSize: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingTop: 80 },
  list: { padding: 20, flexGrow: 1 },
  sep: { height: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  rowText: { flex: 1, gap: 4 },
  name: { fontSize: 17, fontWeight: '600' },
  state: { fontSize: 13 },
  empty: { fontSize: 16 },
  refresh: { fontSize: 15, fontWeight: '600' },
});
