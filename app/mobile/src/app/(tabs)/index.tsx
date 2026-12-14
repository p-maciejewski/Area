import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Workflow, WorkflowExecution } from '@area/shared';
import { AuthColors } from '@/constants/theme';
import { listWorkflowExecutions, listWorkflows, updateWorkflow } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function HomeScreen() {
  const { token } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const c = AuthColors[scheme];
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [executions, setExecutions] = useState<Record<number, WorkflowExecution[]>>({});
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyWorkflowId, setBusyWorkflowId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    listWorkflows(token)
      .then((items) => {
        if (active) setWorkflows(items);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load workflows.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    setError(null);
    if (!token) {
      setRefreshing(false);
      return;
    }
    listWorkflows(token)
      .then(setWorkflows)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load workflows.'))
      .finally(() => setRefreshing(false));
  }, [token]);

  async function toggleWorkflow(workflow: Workflow) {
    if (!token) return;
    setError(null);
    setBusyWorkflowId(workflow.id);
    try {
      const updated = await updateWorkflow(token, workflow.id, !workflow.enabled);
      setWorkflows((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update workflow.');
    } finally {
      setBusyWorkflowId(null);
    }
  }

  async function loadHistory(workflow: Workflow) {
    if (!token) return;
    setError(null);
    setBusyWorkflowId(workflow.id);
    try {
      const history = await listWorkflowExecutions(token, workflow.id);
      setExecutions((current) => ({ ...current, [workflow.id]: history }));
      setExpanded((current) => ({ ...current, [workflow.id]: true }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load execution history.');
    } finally {
      setBusyWorkflowId(null);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.accent} />
        }>
        <Text style={[styles.title, { color: c.textHeading }]}>Mes workflows</Text>
        <Text style={[styles.subtitle, { color: c.text }]}>
          Les workflows activés s’exécutent automatiquement. Les événements survenus pendant une pause ne seront pas rejoués après réactivation. Tire vers le bas pour actualiser.
        </Text>
        <Text style={[styles.note, { color: c.text }]}>
          Le contrôle automatique peut prendre jusqu’à une minute. Pour GitHub, seules les issues ouvertes après la création du workflow le déclenchent.
        </Text>

        {error ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: c.danger }]}>{error}</Text>
        ) : null}

        {loading ? (
          <ActivityIndicator color={c.accent} />
        ) : workflows.length === 0 ? (
          <Text style={[styles.empty, { color: c.text }]}>Aucun workflow enregistré.</Text>
        ) : workflows.map((workflow) => (
          <View key={workflow.id} style={[styles.card, { borderColor: c.border }]}>
            <Text style={[styles.workflowName, { color: c.textHeading }]}>{workflow.name}</Text>
            <Text style={[styles.meta, { color: c.text }]}>
              {workflow.nodes.length} nœud(s) · {workflow.enabled ? 'Activé' : 'Désactivé'}
            </Text>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                disabled={busyWorkflowId === workflow.id}
                onPress={() => void toggleWorkflow(workflow)}
                style={[styles.button, { backgroundColor: c.accent }]}>
                <Text style={styles.buttonText}>
                  {busyWorkflowId === workflow.id ? '…' : workflow.enabled ? 'Désactiver' : 'Activer'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busyWorkflowId === workflow.id}
                onPress={() => void loadHistory(workflow)}
                style={[styles.secondaryButton, { borderColor: c.border }]}>
                <Text style={[styles.secondaryText, { color: c.textHeading }]}>
                  {busyWorkflowId === workflow.id
                    ? 'Chargement…'
                    : expanded[workflow.id] ? 'Rafraîchir l’historique' : 'Afficher l’historique'}
                </Text>
              </Pressable>
              {expanded[workflow.id] ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExpanded((current) => ({ ...current, [workflow.id]: false }))}
                  style={[styles.secondaryButton, { borderColor: c.border }]}>
                  <Text style={[styles.secondaryText, { color: c.textHeading }]}>Masquer</Text>
                </Pressable>
              ) : null}
            </View>

            {expanded[workflow.id] && (
              <View style={[styles.history, { borderTopColor: c.border }]}>
                {executions[workflow.id]?.length ? executions[workflow.id].map((execution) => (
                  <View key={execution.id} style={styles.execution}>
                    <Text style={[styles.executionTitle, { color: c.textHeading }]}>
                      Exécution #{execution.id} · {execution.status}
                      {execution.started_at ? ` · ${new Date(execution.started_at).toLocaleString()}` : ''}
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
                          Entrées : {JSON.stringify(step.inputs)}
                        </Text>
                        <Text selectable style={[styles.json, { color: c.text }]}>
                          Sorties : {JSON.stringify(step.outputs)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )) : (
                  <Text style={[styles.meta, { color: c.text }]}>Aucune exécution pour le moment.</Text>
                )}
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, gap: 14, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20 },
  note: { fontSize: 12, lineHeight: 17 },
  error: { fontSize: 14 },
  empty: { paddingVertical: 24, textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 10 },
  workflowName: { fontSize: 18, fontWeight: '600' },
  meta: { fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  button: { borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  secondaryButton: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 },
  secondaryText: { fontSize: 14, fontWeight: '500' },
  history: { borderTopWidth: 1, paddingTop: 12, gap: 12 },
  execution: { gap: 10 },
  executionTitle: { fontSize: 14, fontWeight: '600' },
  step: { gap: 4, paddingLeft: 10 },
  stepTitle: { fontSize: 13, fontWeight: '500' },
  stepError: { fontSize: 13 },
  json: { fontSize: 12, lineHeight: 17 },
});
