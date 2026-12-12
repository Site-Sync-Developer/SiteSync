import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import {
  CSCS_REVISION_DISCLAIMER,
  formatMockScore,
  formatTrainingWhen,
  readinessColor,
  readinessTitle,
  trainingService,
} from '@sitesync/shared';
import type { ReadinessState, TeamTrainingMember } from '@sitesync/shared';

const FILTERS: { id: 'all' | ReadinessState; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'ready_to_book', label: 'Ready to book' },
  { id: 'revising', label: 'Revising' },
  { id: 'not_started', label: 'Not started' },
  { id: 'card_in_date', label: 'Card in date' },
];

export function CscsTrainingScreen() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['training', 'team'],
    queryFn: () => trainingService.team(),
  });
  const visible = (data?.staff ?? []).filter((person) => filter === 'all' || person.readiness === filter);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#4a026f" />}
    >
      <View style={styles.disclaimer}>
        <Text style={styles.disclaimerText}>{CSCS_REVISION_DISCLAIMER}</Text>
      </View>
      <Text style={styles.lead}>
        Who is revising, who has passed a 45-out-of-50 mock, and whose CSCS card is already in date.
      </Text>
      {isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {error ? <Text style={styles.error}>Could not load training progress.</Text> : null}
      {data ? (
        <View style={styles.summaryRow}>
          <Summary label="Ready to book" value={data.summary.ready_to_book_count} />
          <Summary label="Revising" value={data.summary.revising_count} />
          <Summary label="Not started" value={data.summary.not_started_count} />
          <Summary label="Card in date" value={data.summary.card_in_date_count} />
        </View>
      ) : null}
      <View style={styles.filters}>
        {FILTERS.map((item) => {
          const on = item.id === filter;
          return (
            <Pressable key={item.id} style={[styles.chip, on && styles.chipOn]} onPress={() => setFilter(item.id)}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {!isLoading && visible.length === 0 ? <Text style={styles.empty}>No one in this view.</Text> : null}
      {visible.map((person) => (
        <PersonCard key={person.user_id} person={person} />
      ))}
    </ScrollView>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function PersonCard({ person }: { person: TeamTrainingMember }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{person.name}</Text>
          <Text style={styles.meta}>
            {person.role} · {person.email}
          </Text>
        </View>
        <Text style={[styles.badge, { backgroundColor: readinessColor(person.readiness) }]}>
          {readinessTitle(person.readiness)}
        </Text>
      </View>
      <Text style={styles.line}>Best mock: {formatMockScore(person.best_mock_score, person.best_mock_correct)}</Text>
      <Text style={styles.line}>
        Passes: {person.mock_pass_count} · Attempts: {person.attempt_count}
      </Text>
      <Text style={styles.line}>Last active: {formatTrainingWhen(person.last_active_at)}</Text>
      <Text style={styles.line}>
        CSCS card: {person.cscs_status ?? 'none on file'}
        {person.cscs_expires_at ? ` · expires ${person.cscs_expires_at.slice(0, 10)}` : ''}
      </Text>
      <Text style={styles.note}>{person.readiness_label}</Text>
      {person.weak_topics.length > 0 ? (
        <Text style={styles.weak}>
          Weak topics: {person.weak_topics.map((topic) => `${topic.title} (${topic.accuracy_percent}%)`).join(', ')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 40 },
  disclaimer: {
    backgroundColor: '#fff8e8',
    borderColor: '#e6d3a1',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  disclaimerText: { color: '#6d5416', fontSize: 13, lineHeight: 18 },
  lead: { color: '#444', fontSize: 15, lineHeight: 22, marginBottom: 12 },
  error: { color: '#b71c1c', marginBottom: 8 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  summary: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e8e8e8',
  },
  summaryValue: { fontSize: 22, fontWeight: '800', color: '#4a026f' },
  summaryLabel: { color: '#707173', fontSize: 12, marginTop: 2 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { borderRadius: 99, borderWidth: 1, borderColor: '#d9c7e6', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#fff' },
  chipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  chipText: { color: '#4a026f', fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  empty: { color: '#707173', marginTop: 8 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e8e8e8',
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  name: { fontSize: 16, fontWeight: '700', color: '#222' },
  meta: { color: '#707173', fontSize: 12, marginTop: 2 },
  badge: { color: '#fff', overflow: 'hidden', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: '700' },
  line: { color: '#333', fontSize: 14, marginTop: 2 },
  note: { color: '#707173', fontSize: 13, lineHeight: 18, marginTop: 8 },
  weak: { color: '#6d4c41', fontSize: 13, lineHeight: 18, marginTop: 6 },
});
