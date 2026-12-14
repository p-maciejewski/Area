// Workflows tab: lists the user's workflows and turns each one on or off.
// Workflows are built on the web only; the server runs the enabled ones on its own.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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

import type { Workflow, WorkflowExecution } from '@area/shared';
import { AuthColors } from '@/constants/theme';
import { ApiError, listWorkflowExecutions, listWorkflows, setWorkflowEnabled } from '@/lib/api';
import { useAuth } from '@/lib/auth';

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
  const [executions, setExecutions] = useState<Record<number, WorkflowExecution[]>>({});
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<number[]>([]);
  const [loadingHistoryId, setLoadingHistoryId] = useState<number | null>(null);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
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

  async function loadHistory(workflow: Workflow) {
    if (!token) {
      return;
    }
    setError(null);
    setLoadingHistoryId(workflow.id);
    try {
      const history = await listWorkflowExecutions(token, workflow.id);
      setExecutions((current) => ({ ...current, [workflow.id]: history }));
      setExpanded((current) => ({ ...current, [workflow.id]: true }));
    } catch (err) {
      handleError(err);
    } finally {
      setLoadingHistoryId(null);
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
            <Text style={[styles.detail, { color: c.text }]}>
              Enabled workflows run automatically. Events that occur while a workflow is paused are
              not replayed when it is re-enabled.
            </Text>
            <Text style={[styles.note, { color: c.text }]}>
              Automatic checks can take up to a minute. For GitHub, only issues opened after the
              workflow is created trigger it.
            </Text>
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
              <Pressable
                accessibilityRole="button"
                disabled={loadingHistoryId === item.id}
                onPress={() => {
                  if (expanded[item.id]) {
                    setExpanded((current) => ({ ...current, [item.id]: false }));
                  } else {
                    void loadHistory(item);
                  }
                }}>
                <Text style={[styles.historyButton, { color: c.accent }]}>
                  {loadingHistoryId === item.id
                    ? 'Loading history…'
                    : expanded[item.id]
                      ? 'Hide history'
                      : executions[item.id]
                        ? 'Refresh history'
                        : 'Show execution history'}
                </Text>
              </Pressable>
            </View>
            <Switch
              value={item.enabled}
              disabled={pending.includes(item.id)}
              onValueChange={(value) => toggle(item, value)}
              trackColor={{ true: c.accent, false: c.border }}
              accessibilityLabel={`${item.enabled ? 'Disable' : 'Enable'} ${item.name}`}
            />
            {expanded[item.id] ? (
              <View style={[styles.history, { borderTopColor: c.border }]}>
                {executions[item.id]?.length ? (
                  executions[item.id].map((execution) => (
                    <View key={execution.id} style={styles.execution}>
                      <Text style={[styles.executionTitle, { color: c.textHeading }]}>
                        Execution #{execution.id} · {execution.status}
                        {execution.started_at
                          ? ` · ${new Date(execution.started_at).toLocaleString()}`
                          : ''}
                      </Text>
                      {execution.steps.map((step) => (
                        <View key={`${execution.id}-${step.position}`} style={styles.step}>
                          <Text style={[styles.stepTitle, { color: c.textHeading }]}>
                            {step.node_name} · {step.status}
                          </Text>
                          {step.error ? (
                            <Text style={[styles.stepError, { color: c.danger }]}>{step.error}</Text>
                          ) : null}
                          <Text selectable style={[styles.json, { color: c.text }]}>
                            Inputs: {JSON.stringify(step.inputs)}
                          </Text>
                          <Text selectable style={[styles.json, { color: c.text }]}>
                            Outputs: {JSON.stringify(step.outputs)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))
                ) : (
                  <Text style={[styles.meta, { color: c.text }]}>No executions yet.</Text>
                )}
              </View>
            ) : null}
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
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  cardText: { flex: 1, gap: 4, minWidth: 180 },
  name: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 14, lineHeight: 20 },
  note: { fontSize: 12, lineHeight: 17 },
  historyButton: { fontSize: 14, fontWeight: '500', paddingTop: 4 },
  meta: { fontSize: 13 },
  history: { flexBasis: '100%', borderTopWidth: 1, paddingTop: 12, gap: 12 },
  execution: { gap: 10 },
  executionTitle: { fontSize: 14, fontWeight: '600' },
  step: { gap: 4, paddingLeft: 10 },
  stepTitle: { fontSize: 13, fontWeight: '500' },
  stepError: { fontSize: 13 },
  json: { fontSize: 12, lineHeight: 17 },
});
