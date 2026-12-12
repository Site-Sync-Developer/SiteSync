import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { trainingService } from '@sitesync/shared';
import type { MockPaper, MockQuestion, TrainingAttempt } from '@sitesync/shared';
import { cscsStyles, errorMessage, PrimaryButton, ProgressTrack, TrainingDisclaimer } from './ui';

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function CscsMockScreen() {
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const [paper, setPaper] = useState<MockPaper | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [remaining, setRemaining] = useState(45 * 60);
  const [result, setResult] = useState<TrainingAttempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const endsAt = useRef<number | null>(null);
  const allowLeave = useRef(false);
  const pendingAction = useRef<Readonly<{ type: string; payload?: object; source?: string; target?: string }> | null>(null);
  const submitted = useRef(false);
  const answersRef = useRef(answers);
  const paperRef = useRef(paper);
  answersRef.current = answers;
  paperRef.current = paper;

  const submit = async () => {
    const current = paperRef.current;
    if (!current || submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const saved = await trainingService.submitAttempt({
        mode: 'MOCK_EXAM',
        session_token: current.session_token,
        answers: current.questions
          .filter((question) => answersRef.current[question.id] !== undefined)
          .map((question) => ({ question_id: question.id, selected_index: answersRef.current[question.id]! })),
      });
      setResult(saved);
      await queryClient.invalidateQueries({ queryKey: ['training', 'readiness'] });
      await queryClient.invalidateQueries({ queryKey: ['training', 'attempts'] });
    } catch (err) {
      submitted.current = false;
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => {
    if (!paper || result) return;
    const tick = () => {
      if (!endsAt.current) return;
      const left = Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) void submitRef.current();
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [paper, result]);

  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (event) => {
      if (allowLeave.current || !paperRef.current || result || submitted.current) return;
      event.preventDefault();
      pendingAction.current = event.data.action;
      setConfirmLeave(true);
    });
    return unsub;
  }, [navigation, result]);

  const leaveMock = () => {
    allowLeave.current = true;
    setConfirmLeave(false);
    const action = pendingAction.current;
    pendingAction.current = null;
    if (action) navigation.dispatch(action);
    else navigation.goBack();
  };

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      const next = await trainingService.startMock();
      endsAt.current = Date.now() + next.duration_seconds * 1000;
      setRemaining(next.duration_seconds);
      setPaper(next);
      setIndex(0);
      setAnswers({});
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  if (result && paper) return <MockResult paper={paper} result={result} />;

  if (!paper) {
    return (
      <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
        <TrainingDisclaimer />
        <Text style={cscsStyles.title}>Timed mock exam</Text>
        <Text style={cscsStyles.body}>
          50 questions drawn from every topic. You have 45 minutes. The pass mark is 45 out of 50. Unanswered questions
          count as wrong, and a paper that runs over time is not a pass.
        </Text>
        <Text style={[cscsStyles.muted, { marginTop: 10 }]}>
          You will not see whether an answer is right until the end. The score is saved to your record.
        </Text>
        {error ? <Text style={[cscsStyles.error, { marginTop: 12 }]}>{error}</Text> : null}
        <PrimaryButton label={starting ? 'Starting…' : 'Start mock'} onPress={() => void start()} disabled={starting} />
      </ScrollView>
    );
  }

  const question = paper.questions[index];
  const answered = paper.questions.filter((item) => answers[item.id] !== undefined).length;
  if (!question) return null;

  return (
    <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
      <View style={styles.top}>
        <Text style={[styles.clock, remaining < 5 * 60 && styles.clockLate]}>{formatClock(remaining)}</Text>
        <Text style={cscsStyles.muted}>
          {index + 1} / {paper.questions.length} · {answered} answered
        </Text>
      </View>
      <ProgressTrack value={(answered / paper.questions.length) * 100} />
      <Text style={[cscsStyles.muted, { marginTop: 14 }]}>{question.topic_title}</Text>
      <MockQuestionCard
        question={question}
        selected={answers[question.id]}
        onSelect={(option) => setAnswers((current) => ({ ...current, [question.id]: option }))}
      />
      <View style={styles.navRow}>
        <Pressable disabled={index === 0} onPress={() => setIndex((value) => Math.max(0, value - 1))}>
          <Text style={[styles.link, index === 0 && styles.linkOff]}>Previous</Text>
        </Pressable>
        {index < paper.questions.length - 1 ? (
          <Pressable onPress={() => setIndex((value) => value + 1)}>
            <Text style={styles.link}>Next</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => {
              const missing = paper.questions.length - Object.keys(answers).length;
              if (missing > 0) {
                setConfirmSubmit(true);
                return;
              }
              void submit();
            }}
            disabled={submitting}
          >
            <Text style={styles.link}>{submitting ? 'Saving…' : 'Submit'}</Text>
          </Pressable>
        )}
      </View>
      {confirmLeave ? (
        <ConfirmBar
          message="Leave the mock? Your score will not be saved."
          stayLabel="Stay"
          goLabel="Leave"
          onStay={() => setConfirmLeave(false)}
          onGo={leaveMock}
        />
      ) : null}
      {confirmSubmit ? (
        <ConfirmBar
          message={`${paper.questions.length - Object.keys(answers).length} question${
            paper.questions.length - Object.keys(answers).length === 1 ? '' : 's'
          } still unanswered. They will be marked wrong.`}
          stayLabel="Keep going"
          goLabel="Submit"
          onStay={() => setConfirmSubmit(false)}
          onGo={() => {
            setConfirmSubmit(false);
            void submit();
          }}
        />
      ) : null}
      {error ? <Text style={[cscsStyles.error, { marginTop: 12 }]}>{error}</Text> : null}
    </ScrollView>
  );
}

function ConfirmBar({
  message,
  stayLabel,
  goLabel,
  onStay,
  onGo,
}: {
  message: string;
  stayLabel: string;
  goLabel: string;
  onStay: () => void;
  onGo: () => void;
}) {
  return (
    <View style={styles.confirm}>
      <Text style={styles.confirmText}>{message}</Text>
      <View style={styles.confirmActions}>
        <Pressable onPress={onStay} style={styles.confirmStay}>
          <Text style={styles.confirmStayText}>{stayLabel}</Text>
        </Pressable>
        <Pressable onPress={onGo} style={styles.confirmGo}>
          <Text style={styles.confirmGoText}>{goLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function MockQuestionCard({
  question,
  selected,
  onSelect,
}: {
  question: MockQuestion;
  selected: number | undefined;
  onSelect: (index: number) => void;
}) {
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={styles.prompt}>{question.prompt}</Text>
      {question.options.map((option, optionIndex) => {
        const chosen = selected === optionIndex;
        return (
          <Pressable
            key={option}
            style={[styles.option, chosen && styles.optionOn]}
            onPress={() => onSelect(optionIndex)}
          >
            <Text style={styles.letter}>{String.fromCharCode(65 + optionIndex)}</Text>
            <Text style={styles.optionText}>{option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MockResult({ paper, result }: { paper: MockPaper; result: TrainingAttempt }) {
  const wrong = (result.review ?? []).filter((row) => !row.correct);
  const timedOut = result.overtime === true;
  const headline = result.passed ? 'Mock passed' : timedOut ? 'Time ran out' : 'Not a pass yet';
  return (
    <ScrollView style={cscsStyles.container} contentContainerStyle={cscsStyles.content}>
      <TrainingDisclaimer />
      <Text style={cscsStyles.title}>{headline}</Text>
      <Text style={cscsStyles.body}>
        {result.correct_count} out of {result.total_questions} ({result.score_percent}%). The pass mark is {paper.pass_mark}{' '}
        out of {paper.question_count}.
      </Text>
      {timedOut ? (
        <Text style={[cscsStyles.body, { marginTop: 8 }]}>
          This paper went past the 45-minute limit, so it is not saved as a pass.
        </Text>
      ) : null}
      <Text style={[styles.section, { marginTop: 18 }]}>Questions to revise</Text>
      {wrong.length === 0 ? <Text style={cscsStyles.body}>You did not miss any questions.</Text> : null}
      {wrong.map((row) => (
        <View key={row.question_id} style={cscsStyles.card}>
          <Text style={cscsStyles.muted}>{row.topic_title}</Text>
          <Text style={[cscsStyles.cardTitle, { marginTop: 4 }]}>{row.prompt}</Text>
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
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  clock: { fontSize: 22, fontWeight: '800', color: '#4a026f' },
  clockLate: { color: '#c62828' },
  prompt: { fontSize: 18, fontWeight: '700', color: '#222', lineHeight: 26, marginVertical: 12 },
  option: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  optionOn: { borderColor: '#4a026f', backgroundColor: '#f6f0fa' },
  letter: { fontWeight: '800', color: '#4a026f', width: 18 },
  optionText: { flex: 1, color: '#222', fontSize: 15, lineHeight: 21 },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  link: { color: '#4a026f', fontWeight: '700', fontSize: 16 },
  linkOff: { color: '#b7a8c4' },
  section: { fontSize: 16, fontWeight: '700', color: '#4a026f', marginBottom: 8 },
  confirm: {
    marginTop: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0d0ea',
    padding: 14,
  },
  confirmText: { color: '#333', fontSize: 15, lineHeight: 21 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16, marginTop: 12 },
  confirmStayText: { color: '#4a026f', fontWeight: '700', fontSize: 16 },
  confirmStay: { paddingVertical: 8, paddingHorizontal: 4 },
  confirmGo: { backgroundColor: '#4a026f', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
  confirmGoText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
