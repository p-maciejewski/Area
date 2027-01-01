// Home tab: how many workflows are on, and what they did last.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Workflow, WorkflowExecution } from '@area/shared';
import { Message, SectionTitle, useAuthColors } from '@/components/form';
import { Text } from '@/components/text';
import { TitleFont } from '@/constants/theme';
import { ApiError, listWorkflowExecutions, listWorkflows } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { errorText, statusText } from '@/lib/i18n';
import { usePreferences } from '@/lib/preferences';

const SHOWN = 8;

type Activity = WorkflowExecution & { workflow: string };

// shortcut: one request per workflow; add a route for all the executions when users have many workflows
async function listActivity(token: string, workflows: Workflow[]): Promise<Activity[]> {
  const lists = await Promise.all(
    workflows.map(async ({ id, name }) =>
      (await listWorkflowExecutions(token, id)).map((execution) => ({ ...execution, workflow: name })),
    ),
  );
  return lists
    .flat()
    .sort((a, b) => b.id - a.id)
    .slice(0, SHOWN);
}

function ActivityRow({ item }: { item: Activity }) {
  const { t, language } = usePreferences();
  const c = useAuthColors();
  const error = item.steps.find((step) => step.error)?.error;
  return (
    <View style={[styles.row, { borderBottomColor: c.border }]}>
      <Text style={[styles.name, { color: c.textHeading }]}>{item.workflow}</Text>
      <View style={styles.result}>
        <Text style={[styles.detail, { color: item.status === 'failed' ? c.danger : c.text }]}>
          {statusText(item.status, t)}
        </Text>
        {item.started_at ? (
          <Text style={[styles.detail, { color: c.text }]}>
            {new Date(item.started_at).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' })}
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text numberOfLines={2} style={[styles.detail, { color: c.text }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export default function HomeScreen() {
  const { token, signOut } = useAuth();
  const { t, language } = usePreferences();
  const c = useAuthColors();
  const [workflows, setWorkflows] = useState<Workflow[] | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    try {
      const list = await listWorkflows(token);
      setActivity(await listActivity(token, list));
      setWorkflows(list);
      setError('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        signOut();
        return;
      }
      setError(errorText(err, t, language));
    }
  }, [token, signOut, t, language]);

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

  const active = workflows?.filter((workflow) => workflow.enabled).length ?? 0;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.accent} />}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.textHeading }]}>
          {t('home')}
        </Text>
        {error ? <Message error text={error} /> : null}
        {!workflows && !error ? <ActivityIndicator color={c.accent} /> : null}
        {workflows?.length === 0 ? (
          <Text style={[styles.text, { color: c.text }]}>{t('noWorkflow')}</Text>
        ) : null}
        {workflows?.length ? (
          <>
            <Text style={[styles.text, { color: c.text }]}>
              {t(active === 1 ? 'activeOne' : 'activeMany', { count: active, total: workflows.length })}
            </Text>
            <View style={styles.section}>
              <SectionTitle>{t('lastExecutions')}</SectionTitle>
            </View>
            {activity.length ? (
              activity.map((item) => <ActivityRow key={item.id} item={item} />)
            ) : (
              <Text style={[styles.text, { color: c.text }]}>{t('noActivity')}</Text>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 48 },
  title: { fontFamily: TitleFont, fontSize: 34, lineHeight: 46, marginBottom: 8 },
  text: { fontSize: 16, lineHeight: 24 },
  section: { marginTop: 32, marginBottom: 4 },
  row: { paddingVertical: 14, gap: 4, borderBottomWidth: 1 },
  name: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  result: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  detail: { fontSize: 14, lineHeight: 20 },
});
