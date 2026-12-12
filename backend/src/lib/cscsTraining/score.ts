import {
  MOCK_PASS_CORRECT,
  MOCK_QUESTION_COUNT,
  TOPIC_PASS_PERCENT,
} from './constants';
import type { ReviewRow, ScoredQuestion, ScoreResult, SubmittedAnswer, TopicBreakdownRow } from './types';

export function scorePercent(correct: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

/** A mock pass is 45 or more out of a 50-question paper, inside the time limit. */
export function isMockPass(correct: number, total: number, overtime: boolean): boolean {
  return total === MOCK_QUESTION_COUNT && correct >= MOCK_PASS_CORRECT && !overtime;
}

/** Topic quizzes pass at 80% of that topic's full question set. */
export function isTopicPass(correct: number, total: number): boolean {
  return total > 0 && scorePercent(correct, total) >= TOPIC_PASS_PERCENT;
}

export function indexAnswers(answers: SubmittedAnswer[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const answer of answers) map.set(answer.questionId, answer.selectedIndex);
  return map;
}

export function scoreQuestionSet(questions: ScoredQuestion[], answers: SubmittedAnswer[]): ScoreResult {
  const selected = indexAnswers(answers);
  const byTopic = new Map<string, TopicBreakdownRow>();
  const review: ReviewRow[] = [];
  let correctCount = 0;

  for (const question of questions) {
    const chosen = selected.get(question.id);
    const selectedIndex = chosen === undefined ? null : chosen;
    const correct = selectedIndex === question.correctIndex;
    if (correct) correctCount += 1;

    const row = byTopic.get(question.topicId) ?? {
      topicId: question.topicId,
      topicTitle: question.topicTitle,
      correct: 0,
      total: 0,
      accuracyPercent: 0,
    };
    row.total += 1;
    if (correct) row.correct += 1;
    byTopic.set(question.topicId, row);

    review.push({
      questionId: question.id,
      topicId: question.topicId,
      topicTitle: question.topicTitle,
      prompt: question.prompt,
      options: question.options,
      selectedIndex,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
      correct,
    });
  }

  const topicBreakdown = [...byTopic.values()].map((row) => ({
    ...row,
    accuracyPercent: scorePercent(row.correct, row.total),
  }));

  return {
    correctCount,
    totalQuestions: questions.length,
    scorePercent: scorePercent(correctCount, questions.length),
    topicBreakdown,
    review,
  };
}
