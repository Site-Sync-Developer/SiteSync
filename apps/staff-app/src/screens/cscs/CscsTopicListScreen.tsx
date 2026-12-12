import React from 'react';
import { Text, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { trainingService } from '@sitesync/shared';
import type { CscsTrainingStackParamList } from '../../navigation/CscsTrainingStack';
import { cscsStyles, errorMessage, TrainingDisclaimer } from './ui';

type Nav = NativeStackNavigationProp<CscsTrainingStackParamList, 'CscsTopicList'>;
type ScreenRoute = RouteProp<CscsTrainingStackParamList, 'CscsTopicList'>;

export function CscsTopicListScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<ScreenRoute>();
  const mode = route.params.mode;
  const { data, isLoading, error } = useQuery({
    queryKey: ['training', 'topics'],
    queryFn: () => trainingService.catalogue(),
  });

  return (
    <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
      <TrainingDisclaimer />
      <Text style={cscsStyles.title}>{mode === 'study' ? 'Study guides' : 'Topic quizzes'}</Text>
      <Text style={cscsStyles.muted}>
        {mode === 'study'
          ? 'Open a topic for the notes and flashcards.'
          : 'Each quiz marks the answer straight away and explains it in plain English. A topic pass is 80%.'}
      </Text>
      {isLoading ? <ActivityIndicator color="#4a026f" style={{ marginTop: 16 }} /> : null}
      {error ? <Text style={[cscsStyles.error, { marginTop: 12 }]}>{errorMessage(error)}</Text> : null}
      {data?.topics.map((topic) => (
        <Pressable
          key={topic.id}
          style={({ pressed }) => [cscsStyles.card, { marginTop: 10 }, pressed && styles.pressed]}
          onPress={() => {
            if (mode === 'study') navigation.navigate('CscsStudy', { topicId: topic.id });
            else navigation.navigate('CscsQuiz', { topicId: topic.id });
          }}
        >
          <Text style={cscsStyles.cardTitle}>{topic.title}</Text>
          <Text style={[cscsStyles.muted, { marginTop: 4 }]}>{topic.summary}</Text>
          <Text style={[cscsStyles.muted, { marginTop: 6 }]}>
            {mode === 'study'
              ? `${topic.note_count} notes · ${topic.flashcard_count} flashcards`
              : `${topic.question_count} questions`}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.9 },
});
