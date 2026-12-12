import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { formatMockScore, readinessColor, readinessTitle, trainingService } from '@sitesync/shared';
import type { CscsTrainingStackParamList } from '../../navigation/CscsTrainingStack';
import { cscsStyles, TrainingDisclaimer } from './ui';

type Nav = NativeStackNavigationProp<CscsTrainingStackParamList, 'CscsHome'>;

const links: {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: (navigation: Nav) => void;
}[] = [
  {
    title: 'Study guides',
    subtitle: 'Notes and flashcards for every topic',
    icon: 'book-outline',
    onPress: (navigation) => navigation.navigate('CscsTopicList', { mode: 'study' }),
  },
  {
    title: 'Topic quizzes',
    subtitle: 'Instant feedback and a plain-English explanation',
    icon: 'help-circle-outline',
    onPress: (navigation) => navigation.navigate('CscsTopicList', { mode: 'quiz' }),
  },
  {
    title: 'Mock exam',
    subtitle: '50 questions, 45 minutes, pass mark 45',
    icon: 'timer-outline',
    onPress: (navigation) => navigation.navigate('CscsMock'),
  },
  {
    title: 'My progress',
    subtitle: 'Best mock score, passes, and weak topics',
    icon: 'stats-chart-outline',
    onPress: (navigation) => navigation.navigate('CscsProgress'),
  },
];

export function CscsHomeScreen() {
  const navigation = useNavigation<Nav>();
  const { data, isLoading } = useQuery({
    queryKey: ['training', 'readiness'],
    queryFn: () => trainingService.readiness(),
  });

  return (
    <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
      <TrainingDisclaimer />
      <Text style={cscsStyles.title}>HS&E revision</Text>
      <Text style={cscsStyles.body}>
        Work through the operatives syllabus, then sit a timed mock. A pass is 45 out of 50 inside 45 minutes. This does
        not book or replace the official test.
      </Text>
      {isLoading ? <ActivityIndicator color="#4a026f" style={{ marginVertical: 12 }} /> : null}
      {data ? (
        <View style={styles.summary}>
          <Text style={[styles.badge, { backgroundColor: readinessColor(data.readiness) }]}>
            {readinessTitle(data.readiness)}
          </Text>
          <Text style={styles.summaryLine}>Best mock: {formatMockScore(data.best_mock_score, data.best_mock_correct)}</Text>
          <Text style={styles.summaryLine}>
            Mock passes: {data.mock_pass_count} · Topic quizzes: {data.topic_quiz_count}
          </Text>
          <Text style={styles.summaryNote}>{data.readiness_label}</Text>
        </View>
      ) : null}
      {links.map((link) => (
        <Pressable
          key={link.title}
          style={({ pressed }) => [cscsStyles.card, styles.row, pressed && styles.pressed]}
          onPress={() => link.onPress(navigation)}
        >
          <View style={styles.icon}>
            <Ionicons name={link.icon} size={22} color="#4a026f" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={cscsStyles.cardTitle}>{link.title}</Text>
            <Text style={cscsStyles.muted}>{link.subtitle}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#897c98" />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  summary: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginVertical: 16, borderWidth: 1, borderColor: '#e8e8e8' },
  badge: { alignSelf: 'flex-start', color: '#fff', overflow: 'hidden', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, fontWeight: '700', marginBottom: 8 },
  summaryLine: { color: '#333', fontSize: 15, marginTop: 2 },
  summaryNote: { color: '#707173', fontSize: 13, lineHeight: 18, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#f0e6f5', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.9 },
});
