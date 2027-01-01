// Workflows tab: lists the user's workflows, turns each one on or off, and deletes them.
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
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Workflow, WorkflowExecution } from '@area/shared';
import { SubmitButton } from '@/components/form';
import { Text } from '@/components/text';
import { AuthColors, TitleFont } from '@/constants/theme';
import {
  ApiError,
  deleteWorkflow,
  listWorkflowExecutions,
  listWorkflows,
  setWorkflowEnabled,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { errorText, statusText, type Translate } from '@/lib/i18n';
import { usePreferences } from '@/lib/preferences';

function summary(workflow: Workflow, t: Translate) {
  const trigger = workflow.nodes.find((node) => node.kind === 'trigger');
  const reactions = workflow.nodes.filter((node) => node.kind === 'reaction').length;
  const start = trigger ? `${trigger.service}.${trigger.action}` : t('noTrigger');
  return reactions === 1
    ? t('summaryOne', { trigger: start })
    : t('summaryMany', { trigger: start, count: reactions });
}

export default function WorkflowsScreen() {
  const { token, signOut } = useAuth();
  const { t, language } = usePreferences();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];

  const [workflows, setWorkflows] = useState<Workflow[] | null>(null);
  const [executions, setExecutions] = useState<Record<number, WorkflowExecution[]>>({});
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<number[]>([]);
  const [loadingHistoryId, setLoadingHistoryId] = useState<number | null>(null);
  // Workflow whose deletion waits for a confirmation, then for the server
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        signOut();
        return;
      }
      setError(errorText(err, t, language));
    },
    [signOut, t, language],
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

  async function remove(workflow: Workflow) {
    if (!token) {
      return;
    }
    setDeletingId(workflow.id);
    try {
      await deleteWorkflow(token, workflow.id).catch((err: unknown) => {
        // Already deleted from another device
        if (!(err instanceof ApiError && err.status === 404)) {
          throw err;
        }
      });
      setWorkflows((list) => list?.filter((item) => item.id !== workflow.id) ?? null);
      setConfirmingId(null);
      setError(null);
    } catch (err) {
      handleError(err);
    } finally {
      setDeletingId(null);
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
            <Text style={[styles.title, { color: c.textHeading }]}>{t('workflows')}</Text>
            <Text style={[styles.detail, { color: c.text }]}>
              {t('workflowsHint')}
            </Text>
            <Text style={[styles.note, { color: c.text }]}>
              {t('workflowsNote')}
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
              {t('noWorkflow')}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={styles.cardText}>
              <Text style={[styles.name, { color: c.textHeading }]}>{item.name}</Text>
              <Text style={[styles.detail, { color: c.text }]}>{summary(item, t)}</Text>
              <Text style={[styles.detail, { color: item.enabled ? c.accent : c.text }]}>
                {item.enabled ? t('enabled') : t('disabled')}
              </Text>
              <View style={styles.links}>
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
                      ? t('loadingHistory')
                      : expanded[item.id]
                        ? t('hideHistory')
                        : executions[item.id]
                          ? t('refreshHistory')
                          : t('showHistory')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={confirmingId === item.id ? t('cancel') : t('deleteName', { name: item.name })}
                  accessibilityState={{ expanded: confirmingId === item.id }}
                  aria-expanded={confirmingId === item.id}
                  disabled={deletingId === item.id}
                  onPress={() => setConfirmingId(confirmingId === item.id ? null : item.id)}>
                  <Text style={[styles.historyButton, { color: confirmingId === item.id ? c.accent : c.danger }]}>
                    {confirmingId === item.id ? t('cancel') : t('delete')}
                  </Text>
                </Pressable>
              </View>
            </View>
            <Switch
              value={item.enabled}
              disabled={pending.includes(item.id)}
              onValueChange={(value) => toggle(item, value)}
              trackColor={{ true: c.accent, false: c.control }}
              accessibilityLabel={t(item.enabled ? 'disableName' : 'enableName', { name: item.name })}
            />
            {confirmingId === item.id ? (
              <View style={[styles.history, { borderTopColor: c.border }]}>
                <Text style={[styles.detail, { color: c.text }]}>{t('deleteHint')}</Text>
                <SubmitButton
                  look="danger"
                  label={t('deleteWorkflow')}
                  busy={deletingId === item.id}
                  onPress={() => remove(item)}
                />
              </View>
            ) : null}
            {expanded[item.id] ? (
              <View style={[styles.history, { borderTopColor: c.border }]}>
                {executions[item.id]?.length ? (
                  executions[item.id].map((execution) => (
                    <View key={execution.id} style={styles.execution}>
                      <Text style={[styles.executionTitle, { color: c.textHeading }]}>
                        {t('execution', { id: execution.id })} · {statusText(execution.status, t)}
                        {execution.started_at
                          ? ` · ${new Date(execution.started_at).toLocaleString(language)}`
                          : ''}
                      </Text>
                      {execution.steps.map((step) => (
                        <View key={`${execution.id}-${step.position}`} style={styles.step}>
                          <Text style={[styles.stepTitle, { color: c.textHeading }]}>
                            {step.node_name} · {statusText(step.status, t)}
                          </Text>
                          {step.error ? (
                            <Text style={[styles.stepError, { color: c.danger }]}>{step.error}</Text>
                          ) : null}
                          <Text selectable style={[styles.json, { color: c.text }]}>
                            {t('inputs')}: {JSON.stringify(step.inputs)}
                          </Text>
                          <Text selectable style={[styles.json, { color: c.text }]}>
                            {t('outputs')}: {JSON.stringify(step.outputs)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))
                ) : (
                  <Text style={[styles.meta, { color: c.text }]}>{t('noExecution')}</Text>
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
  title: { fontFamily: TitleFont, fontSize: 34, lineHeight: 46 },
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
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  historyButton: { fontSize: 14, fontWeight: '500', paddingVertical: 6 },
  meta: { fontSize: 13 },
  history: { flexBasis: '100%', borderTopWidth: 1, paddingTop: 12, gap: 12 },
  execution: { gap: 10 },
  executionTitle: { fontSize: 14, fontWeight: '600' },
  step: { gap: 4, paddingLeft: 10 },
  stepTitle: { fontSize: 13, fontWeight: '500' },
  stepError: { fontSize: 13 },
  json: { fontSize: 12, lineHeight: 17 },
});
