import { classifyTicket, type TicketStatus } from '../ticketStatus';
import { TOPICS } from './bank';
import {
  WEAK_TOPIC_MIN_QUESTIONS,
  WEAK_TOPIC_PERCENT,
  type ReadinessState,
} from './constants';
import { parseTopicBreakdown } from './breakdown';

export type AttemptSnapshot = {
  mode: 'TOPIC_QUIZ' | 'MOCK_EXAM';
  scorePercent: number;
  correctCount: number;
  passed: boolean;
  topicBreakdown: unknown;
  createdAt: Date;
};

export type CscsTicketSnapshot = {
  expiresAt: Date;
  cardNumber: string | null;
};

export type TopicAccuracy = {
  topicId: string;
  title: string;
  correct: number;
  total: number;
  accuracyPercent: number;
};

export type WeakTopic = {
  topicId: string;
  title: string;
  accuracyPercent: number;
};

export type ReadinessReport = {
  attemptCount: number;
  topicQuizCount: number;
  mockExamCount: number;
  mockPassCount: number;
  bestMockScore: number | null;
  bestMockCorrect: number | null;
  lastAttemptAt: Date | null;
  topicAccuracy: TopicAccuracy[];
  weakTopics: WeakTopic[];
  notStartedTopics: { topicId: string; title: string }[];
  readiness: ReadinessState;
  readinessLabel: string;
  cscsStatus: TicketStatus | null;
  cscsExpiresAt: Date | null;
  cscsCardNumber: string | null;
  cscsDaysUntilExpiry: number | null;
};

export function summariseReadiness(
  attempts: AttemptSnapshot[],
  cscsTickets: CscsTicketSnapshot[],
  now = new Date()
): ReadinessReport {
  const mocks = attempts.filter((attempt) => attempt.mode === 'MOCK_EXAM');
  const passes = mocks.filter((attempt) => attempt.passed);
  let bestMockScore: number | null = null;
  let bestMockCorrect: number | null = null;
  for (const mock of mocks) {
    if (bestMockScore === null || mock.scorePercent > bestMockScore) {
      bestMockScore = mock.scorePercent;
      bestMockCorrect = mock.correctCount;
    }
  }
  const lastAttemptAt = attempts.reduce<Date | null>((latest, attempt) => {
    if (!latest || attempt.createdAt > latest) return attempt.createdAt;
    return latest;
  }, null);

  const totals = new Map<string, { correct: number; total: number }>();
  for (const attempt of attempts) {
    for (const row of parseTopicBreakdown(attempt.topicBreakdown)) {
      const current = totals.get(row.topicId) ?? { correct: 0, total: 0 };
      current.correct += row.correct;
      current.total += row.total;
      totals.set(row.topicId, current);
    }
  }

  const topicAccuracy: TopicAccuracy[] = TOPICS.map((topic) => {
    const stats = totals.get(topic.id) ?? { correct: 0, total: 0 };
    const accuracyPercent = stats.total === 0 ? 0 : Math.round((stats.correct / stats.total) * 100);
    return {
      topicId: topic.id,
      title: topic.title,
      correct: stats.correct,
      total: stats.total,
      accuracyPercent,
    };
  });

  const weakTopics = topicAccuracy
    .filter((topic) => topic.total >= WEAK_TOPIC_MIN_QUESTIONS && topic.accuracyPercent < WEAK_TOPIC_PERCENT)
    .map((topic) => ({
      topicId: topic.topicId,
      title: topic.title,
      accuracyPercent: topic.accuracyPercent,
    }))
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent || a.title.localeCompare(b.title));

  const notStartedTopics = topicAccuracy
    .filter((topic) => topic.total === 0)
    .map((topic) => ({ topicId: topic.topicId, title: topic.title }));

  const cscs = pickCurrentCscs(cscsTickets);
  const classified = cscs ? classifyTicket(cscs.expiresAt, now) : null;
  const cscsStatus = classified?.status ?? null;
  const readiness = readinessState(attempts.length, passes.length, cscsStatus);
  return {
    attemptCount: attempts.length,
    topicQuizCount: attempts.filter((attempt) => attempt.mode === 'TOPIC_QUIZ').length,
    mockExamCount: mocks.length,
    mockPassCount: passes.length,
    bestMockScore,
    bestMockCorrect,
    lastAttemptAt,
    topicAccuracy,
    weakTopics,
    notStartedTopics,
    readiness,
    readinessLabel: labelFor(readiness, cscsStatus),
    cscsStatus,
    cscsExpiresAt: cscs?.expiresAt ?? null,
    cscsCardNumber: cscs?.cardNumber ?? null,
    cscsDaysUntilExpiry: classified?.daysUntilExpiry ?? null,
  };
}

function pickCurrentCscs(tickets: CscsTicketSnapshot[]): CscsTicketSnapshot | null {
  if (tickets.length === 0) return null;
  return tickets.reduce((best, ticket) => (ticket.expiresAt > best.expiresAt ? ticket : best));
}

export function readinessState(
  attemptCount: number,
  mockPassCount: number,
  cscsStatus: TicketStatus | null
): ReadinessState {
  if (cscsStatus === 'valid') return 'card_in_date';
  if (mockPassCount > 0) return 'ready_to_book';
  if (attemptCount > 0) return 'revising';
  return 'not_started';
}

export function labelFor(state: ReadinessState, cscsStatus: TicketStatus | null): string {
  if (state === 'card_in_date') {
    return 'CSCS card is in date. Use revision to stay sharp before renewal.';
  }
  if (state === 'ready_to_book') {
    if (cscsStatus === 'expiring') {
      return 'Ready to book. Your CSCS card is due for renewal and a mock met the 45/50 pass mark.';
    }
    if (cscsStatus === 'expired') {
      return 'Ready to book. Your CSCS card has expired and a mock met the 45/50 pass mark.';
    }
    return 'Ready to book the official HS&E test. A mock met the 45/50 pass mark.';
  }
  if (state === 'revising') {
    if (cscsStatus === 'expiring' || cscsStatus === 'expired') {
      return 'Your CSCS card needs renewal. Keep revising until a mock scores at least 45 out of 50.';
    }
    return 'Keep revising. A mock pass is 45 out of 50 inside 45 minutes.';
  }
  if (cscsStatus === 'expired') {
    return 'Not started. Your CSCS card has expired. Begin revision before you book.';
  }
  return 'Not started. Work through the topics, then sit a 50-question mock.';
}
