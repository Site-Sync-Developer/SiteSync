import React from 'react';
import { View, Text, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import {
  formatMockScore,
  formatTrainingWhen,
  readinessColor,
  readinessTitle,
  trainingService,
} from '@sitesync/shared';
import { cscsStyles, errorMessage, TrainingDisclaimer } from './ui';

export function CscsProgressScreen() {
  const readiness = useQuery({
    queryKey: ['training', 'readiness'],
    queryFn: () => trainingService.readiness(),
  });
  const attempts = useQuery({
    queryKey: ['training', 'attempts'],
    queryFn: () => trainingService.attempts(),
  });
  const data = readiness.data;

  return (
    <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
      <TrainingDisclaimer />
      {readiness.isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {readiness.error ? <Text style={cscsStyles.error}>{errorMessage(readiness.error)}</Text> : null}
      {data ? (
        <>
          <Text style={[styles.badge, { backgroundColor: readinessColor(data.readiness) }]}>
            {readinessTitle(data.readiness)}
          </Text>
          <Text style={[cscsStyles.body, { marginTop: 10 }]}>{data.readiness_label}</Text>
          <View style={styles.grid}>
            <Stat label="Best mock" value={formatMockScore(data.best_mock_score, data.best_mock_correct)} />
            <Stat label="Mock passes" value={String(data.mock_pass_count)} />
            <Stat label="Topic quizzes" value={String(data.topic_quiz_count)} />
            <Stat label="Last active" value={formatTrainingWhen(data.last_attempt_at)} />
          </View>
          {data.cscs_ticket ? (
            <Text style={[cscsStyles.muted, { marginBottom: 12 }]}>
              CSCS card on file: {data.cscs_ticket.status}
              {data.cscs_ticket.expires_at ? `, expires ${data.cscs_ticket.expires_at.slice(0, 10)}` : ''}
            </Text>
          ) : (
            <Text style={[cscsStyles.muted, { marginBottom: 12 }]}>No CSCS card on your tickets yet.</Text>
          )}
          <Text style={styles.section}>Weak topics</Text>
          {data.weak_topics.length === 0 ? (
            <Text style={cscsStyles.muted}>
              {data.attempt_count === 0
                ? 'Sit a quiz or a mock and the topics you struggle with will show up here.'
                : 'Nothing under 80% from the questions you have answered so far.'}
            </Text>
          ) : (
            data.weak_topics.map((topic) => (
              <View key={topic.topic_id} style={cscsStyles.card}>
                <Text style={cscsStyles.cardTitle}>{topic.title}</Text>
                <Text style={cscsStyles.muted}>{topic.accuracy_percent}% so far. Revise this before the next mock.</Text>
              </View>
            ))
          )}
          {data.not_started_topics.length > 0 ? (
            <>
              <Text style={styles.section}>Not started</Text>
              {data.not_started_topics.map((topic) => (
                <Text key={topic.topic_id} style={[cscsStyles.muted, { marginBottom: 4 }]}>
                  {topic.title}
                </Text>
              ))}
            </>
          ) : null}
        </>
      ) : null}
      <Text style={styles.section}>Recent attempts</Text>
      {attempts.isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {attempts.data && attempts.data.length === 0 ? <Text style={cscsStyles.muted}>No attempts saved yet.</Text> : null}
      {attempts.data?.slice(0, 12).map((attempt) => (
        <View key={attempt.id} style={cscsStyles.card}>
          <Text style={cscsStyles.cardTitle}>
            {attempt.mode === 'MOCK_EXAM' ? 'Mock exam' : 'Topic quiz'} · {attempt.score_percent}%
          </Text>
          <Text style={cscsStyles.muted}>
            {attempt.correct_count}/{attempt.total_questions}
            {attempt.passed ? ' · Pass' : ' · Not a pass'} · {formatTrainingWhen(attempt.created_at)}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    color: '#fff',
    overflow: 'hidden',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontWeight: '700',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 14 },
  stat: { width: '48%', backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e8e8e8' },
  statValue: { color: '#4a026f', fontWeight: '700', fontSize: 16 },
  statLabel: { color: '#707173', fontSize: 12, marginTop: 4 },
  section: { fontSize: 16, fontWeight: '700', color: '#4a026f', marginTop: 16, marginBottom: 8 },
});
