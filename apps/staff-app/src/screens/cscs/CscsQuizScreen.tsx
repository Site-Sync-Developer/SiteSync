import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { trainingService } from '@sitesync/shared';
import type { StudyQuestion, TrainingAttempt } from '@sitesync/shared';
import type { CscsTrainingStackParamList } from '../../navigation/CscsTrainingStack';
import { cscsStyles, errorMessage, ProgressTrack, TrainingDisclaimer } from './ui';

type ScreenRoute = RouteProp<CscsTrainingStackParamList, 'CscsQuiz'>;

export function CscsQuizScreen() {
  const route = useRoute<ScreenRoute>();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ['training', 'topic', route.params.topicId],
    queryFn: () => trainingService.topic(route.params.topicId),
  });
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [startedAt] = useState(() => Date.now());
  const [result, setResult] = useState<TrainingAttempt | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const questions = data?.questions ?? [];
  const question = questions[index];
  const answeredCount = questions.filter((item) => answers[item.id] !== undefined).length;

  const submit = async () => {
    if (!data || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const saved = await trainingService.submitAttempt({
        mode: 'TOPIC_QUIZ',
        topic_id: data.id,
        duration_seconds: Math.round((Date.now() - startedAt) / 1000),
        answers: questions
          .filter((item) => answers[item.id] !== undefined)
          .map((item) => ({ question_id: item.id, selected_index: answers[item.id]! })),
      });
      setResult(saved);
      await queryClient.invalidateQueries({ queryKey: ['training', 'readiness'] });
      await queryClient.invalidateQueries({ queryKey: ['training', 'attempts'] });
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[cscsStyles.container, styles.center]}>
        <ActivityIndicator color="#4a026f" />
      </View>
    );
  }
  if (error || !data) {
    return (
      <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
        <Text style={cscsStyles.error}>{errorMessage(error)}</Text>
      </ScrollView>
    );
  }
  if (result) return <QuizResult topicTitle={data.title} passPercent={data.pass_percent} result={result} />;
  if (!question) {
    return (
      <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
        <Text style={cscsStyles.body}>This topic has no questions yet.</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
      <TrainingDisclaimer />
      <Text style={styles.topicTitle}>{data.title}</Text>
      <Text style={cscsStyles.muted}>
        Question {index + 1} of {questions.length}
      </Text>
      <View style={{ marginVertical: 8 }}>
        <ProgressTrack value={(answeredCount / questions.length) * 100} />
      </View>
      <QuestionCard
        question={question}
        selected={answers[question.id]}
        onSelect={(option) => {
          if (answers[question.id] !== undefined) return;
          setAnswers((current) => ({ ...current, [question.id]: option }));
        }}
      />
      <View style={styles.navRow}>
        <Pressable disabled={index === 0} onPress={() => setIndex((value) => Math.max(0, value - 1))}>
          <Text style={[styles.link, index === 0 && styles.linkOff]}>Previous</Text>
        </Pressable>
        {index < questions.length - 1 ? (
          <Pressable onPress={() => setIndex((value) => value + 1)}>
            <Text style={styles.link}>Next</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => void submit()} disabled={submitting}>
            <Text style={styles.link}>{submitting ? 'Saving…' : 'Finish quiz'}</Text>
          </Pressable>
        )}
      </View>
      {submitError ? <Text style={cscsStyles.error}>{submitError}</Text> : null}
    </ScrollView>
  );
}

function QuestionCard({
  question,
  selected,
  onSelect,
}: {
  question: StudyQuestion;
  selected: number | undefined;
  onSelect: (index: number) => void;
}) {
  const revealed = selected !== undefined;
  return (
    <View>
      <Text style={styles.prompt}>{question.prompt}</Text>
      {question.options.map((option, optionIndex) => {
        const chosen = selected === optionIndex;
        const correct = revealed && optionIndex === question.correct_index;
        const wrong = revealed && chosen && !correct;
        return (
          <Pressable
            key={option}
            style={[styles.option, correct && styles.optionCorrect, wrong && styles.optionWrong]}
            onPress={() => onSelect(optionIndex)}
            disabled={revealed}
          >
            <Text style={styles.letter}>{String.fromCharCode(65 + optionIndex)}</Text>
            <Text style={styles.optionText}>{option}</Text>
          </Pressable>
        );
      })}
      {revealed ? (
        <View style={styles.explain}>
          <Text style={styles.explainTitle}>{selected === question.correct_index ? 'Correct' : 'Not quite'}</Text>
          <Text style={cscsStyles.body}>{question.explanation}</Text>
        </View>
      ) : (
        <Text style={[cscsStyles.muted, { marginTop: 4 }]}>Choose an answer to see why.</Text>
      )}
    </View>
  );
}

function QuizResult({
  topicTitle,
  passPercent,
  result,
}: {
  topicTitle: string;
  passPercent: number;
  result: TrainingAttempt;
}) {
  const wrong = useMemo(() => (result.review ?? []).filter((row) => !row.correct), [result.review]);
  return (
    <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
      <TrainingDisclaimer />
      <Text style={cscsStyles.title}>{result.passed ? 'Topic passed' : 'Keep revising'}</Text>
      <Text style={cscsStyles.body}>
        {topicTitle}: {result.correct_count} out of {result.total_questions} ({result.score_percent}%). A pass is{' '}
        {passPercent}%.
      </Text>
      <Text style={[cscsStyles.muted, { marginVertical: 10 }]}>This score is the one saved to your record.</Text>
      {wrong.length === 0 ? <Text style={cscsStyles.body}>Every answer was right.</Text> : null}
      {wrong.map((row) => (
        <View key={row.question_id} style={cscsStyles.card}>
          <Text style={cscsStyles.cardTitle}>{row.prompt}</Text>
          <Text style={[cscsStyles.muted, { marginTop: 6 }]}>
            Your answer: {row.selected_index == null ? 'Not answered' : row.options[row.selected_index]}
          </Text>
          <Text style={[cscsStyles.body, { marginTop: 4 }]}>Correct: {row.options[row.correct_index]}</Text>
          <Text style={[cscsStyles.body, { marginTop: 8 }]}>{row.explanation}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  topicTitle: { fontSize: 16, fontWeight: '700', color: '#4a026f', marginBottom: 4 },
  prompt: { fontSize: 18, fontWeight: '700', color: '#222', lineHeight: 26, marginBottom: 12 },
  option: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  optionCorrect: { borderColor: '#2e7d32', backgroundColor: '#e8f5e9' },
  optionWrong: { borderColor: '#c62828', backgroundColor: '#ffebee' },
  letter: { fontWeight: '800', color: '#4a026f', width: 18 },
  optionText: { flex: 1, color: '#222', fontSize: 15, lineHeight: 21 },
  explain: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginTop: 8, borderWidth: 1, borderColor: '#e8e8e8' },
  explainTitle: { fontWeight: '700', color: '#4a026f', marginBottom: 4 },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  link: { color: '#4a026f', fontWeight: '700', fontSize: 16 },
  linkOff: { color: '#b7a8c4' },
});
