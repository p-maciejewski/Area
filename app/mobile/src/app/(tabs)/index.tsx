// Workflows tab: lists the user's workflows and turns each one on or off.
// Workflows are built on the web only; the server runs the enabled ones on its own.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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

// "github.issue_opened, then 4 reactions"
function summary(workflow: Workflow) {
  const trigger = workflow.nodes.find((node) => node.kind === 'trigger');
  const reactions = workflow.nodes.filter((node) => node.kind === 'reaction').length;
  const start = trigger ? `${trigger.service}.${trigger.action}` : 'no trigger';
  return `${start}, then ${reactions} reaction${reactions === 1 ? '' : 's'}`;
}

export default function WorkflowsScreen() {
  const { token, signOut } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [workflows, setWorkflows] = useState<Workflow[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Ids whose switch is waiting for the server
  const [pending, setPending] = useState<number[]>([]);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        // The token was revoked or the account deleted: back to the login screen
        signOut();
        return;
      }
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    },
    [signOut],
  );

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    try {
      setWorkflows(await listWorkflows(token));
      setError(null);
    } catch (err) {
      handleError(err);
    }
  }, [token, handleError]);

  // Reload each time the tab is shown, so a workflow created on the web appears
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function toggle(workflow: Workflow, enabled: boolean) {
    if (!token) {
      return;
    }
    const replace = (value: boolean) =>
      setWorkflows((list) =>
        list?.map((item) => (item.id === workflow.id ? { ...item, enabled: value } : item)) ?? null,
      );
    // Show the new state at once, and put the old one back if the server refuses
    replace(enabled);
    setPending((ids) => [...ids, workflow.id]);
    try {
      const saved = await setWorkflowEnabled(token, workflow.id, enabled);
      replace(saved.enabled);
      setError(null);
    } catch (err) {
      replace(!enabled);
      handleError(err);
    } finally {
      setPending((ids) => ids.filter((id) => id !== workflow.id));
    }
  }

  if (workflows === null && !error) {
    return (
      <SafeAreaView style={[styles.safe, styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator color={c.accent} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <FlatList
        data={workflows ?? []}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.accent} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={[styles.title, { color: c.textHeading }]}>Workflows</Text>
            {error ? (
              <Text style={[styles.error, { color: c.danger }]} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          workflows ? (
            <Text style={[styles.empty, { color: c.text }]}>
              No workflow yet. Build one from the web client, then pull down to refresh.
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { borderColor: c.border }]}>
            <View style={styles.cardText}>
              <Text style={[styles.name, { color: c.textHeading }]}>{item.name}</Text>
              <Text style={[styles.detail, { color: c.text }]}>{summary(item)}</Text>
              <Text style={[styles.detail, { color: item.enabled ? c.accent : c.text }]}>
                {item.enabled ? 'Enabled' : 'Disabled'}
              </Text>
            </View>
            <Switch
              value={item.enabled}
              disabled={pending.includes(item.id)}
              onValueChange={(value) => toggle(item, value)}
              trackColor={{ true: c.accent, false: c.border }}
              accessibilityLabel={`${item.enabled ? 'Disable' : 'Enable'} ${item.name}`}
            />
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 120, gap: 12 },
  header: { gap: 8, marginBottom: 8 },
  title: { fontSize: 28, fontWeight: '700' },
  error: { fontSize: 14 },
  empty: { fontSize: 15, lineHeight: 22 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  cardText: { flex: 1, gap: 4 },
  name: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 14 },
});
