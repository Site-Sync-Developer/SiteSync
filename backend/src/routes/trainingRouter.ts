import { randomInt, randomUUID } from 'crypto';
import { Router } from 'express';
import type { RequestHandler, Response } from 'express';
import type { AuthedRequest } from '../middleware/auth';
import { getTopic, questionsByIds, TOPICS, topicQuestions } from '../lib/cscsTraining/bank';
import {
  CSCS_REVISION_DISCLAIMER,
  MOCK_DURATION_SECONDS,
  MOCK_GRACE_SECONDS,
  MOCK_PASS_CORRECT,
  MOCK_QUESTION_COUNT,
  MOCK_SESSION_MAX_AGE_SECONDS,
  TOPIC_PASS_PERCENT,
} from '../lib/cscsTraining/constants';
import { selectMockQuestionIds } from '../lib/cscsTraining/paper';
import { summariseReadiness, type AttemptSnapshot, type CscsTicketSnapshot } from '../lib/cscsTraining/readiness';
import { isMockPass, isTopicPass, scoreQuestionSet } from '../lib/cscsTraining/score';
import { signMockSession, trainingSecret, verifyMockSession } from '../lib/cscsTraining/session';
import type { ReviewRow, ScoredQuestion, SubmittedAnswer, TopicBreakdownRow } from '../lib/cscsTraining/types';

export type TrainingMode = 'TOPIC_QUIZ' | 'MOCK_EXAM';

export type AttemptRecord = {
  id: string;
  companyId: string;
  userId: string;
  mode: TrainingMode;
  topicId: string | null;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  passed: boolean;
  durationSeconds: number | null;
  topicBreakdown: TopicBreakdownRow[];
  createdAt: Date;
};

export type TrainingUserRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  companyId: string | null;
  isActive: boolean;
  deletedAt: Date | null;
};

export type TrainingTicketRow = {
  userId: string;
  companyId: string;
  ticketType: string;
  cardNumber: string | null;
  expiresAt: Date;
};

type AttemptWhere = {
  companyId: string;
  userId?: string | { in: string[] };
};

type UserWhere = {
  companyId: string;
  deletedAt: null;
  isActive: true;
  role: { in: string[] };
};

type TicketWhere = {
  companyId: string;
  userId: { in: string[] };
  ticketType: { equals: string; mode: 'insensitive' };
};

export interface TrainingStore {
  trainingAttempt: {
    create(args: { data: Omit<AttemptRecord, 'createdAt'> & { createdAt?: Date } }): Promise<AttemptRecord>;
    findMany(args: { where: AttemptWhere; orderBy?: { createdAt: 'desc' } }): Promise<AttemptRecord[]>;
  };
  user: {
    findMany(args: {
      where: UserWhere;
      select: { id: true; firstName: true; lastName: true; email: true; role: true };
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }];
    }): Promise<Pick<TrainingUserRow, 'id' | 'firstName' | 'lastName' | 'email' | 'role'>[]>;
  };
  staffTicket: {
    findMany(args: {
      where: TicketWhere;
      select: { userId: true; cardNumber: true; expiresAt: true; ticketType: true };
    }): Promise<Pick<TrainingTicketRow, 'userId' | 'cardNumber' | 'expiresAt' | 'ticketType'>[]>;
  };
}

export type TrainingDeps = {
  store: TrainingStore;
  authenticate: RequestHandler;
  now?: () => Date;
  secret?: string;
};

const TEAM_ROLES = ['staff', 'supervisor', 'admin'];

function roleOf(req: AuthedRequest): string | undefined {
  if (req.userRole === 'superadmin') return 'superadmin';
  return req.membershipRole ?? req.userRole;
}

function isManager(req: AuthedRequest): boolean {
  const role = roleOf(req);
  return role === 'admin' || role === 'supervisor' || role === 'superadmin';
}

function requireCompany(req: AuthedRequest, res: Response): string | null {
  if (!req.userId) {
    res.status(401).json({ error: 'Missing or invalid authorization' });
    return null;
  }
  if (!req.companyId) {
    res.status(400).json({ error: 'Choose a company' });
    return null;
  }
  return req.companyId;
}

export function attemptJson(
  attempt: AttemptRecord,
  extra?: { review?: ReviewRow[]; overtime?: boolean }
) {
  return {
    id: attempt.id,
    company_id: attempt.companyId,
    user_id: attempt.userId,
    mode: attempt.mode,
    topic_id: attempt.topicId,
    total_questions: attempt.totalQuestions,
    correct_count: attempt.correctCount,
    score_percent: attempt.scorePercent,
    passed: attempt.passed,
    duration_seconds: attempt.durationSeconds,
    topic_breakdown: attempt.topicBreakdown,
    created_at: attempt.createdAt.toISOString(),
    ...(extra?.review ? { review: extra.review.map(reviewJson) } : {}),
    ...(extra?.overtime !== undefined ? { overtime: extra.overtime } : {}),
  };
}

function reviewJson(row: ReviewRow) {
  return {
    question_id: row.questionId,
    topic_id: row.topicId,
    topic_title: row.topicTitle,
    prompt: row.prompt,
    options: row.options,
    selected_index: row.selectedIndex,
    correct_index: row.correctIndex,
    explanation: row.explanation,
    correct: row.correct,
  };
}

function publicQuestion(question: ScoredQuestion) {
  return {
    id: question.id,
    topic_id: question.topicId,
    topic_title: question.topicTitle,
    prompt: question.prompt,
    options: question.options,
  };
}

function studyQuestion(question: ScoredQuestion) {
  return {
    ...publicQuestion(question),
    correct_index: question.correctIndex,
    explanation: question.explanation,
  };
}

export function parseAnswers(body: unknown): SubmittedAnswer[] | { error: string } {
  const raw = (body as { answers?: unknown } | null)?.answers;
  if (!Array.isArray(raw)) return { error: 'answers must be a list' };
  const answers: SubmittedAnswer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return { error: 'Each answer needs a question id and a selected option' };
    const row = item as { question_id?: unknown; questionId?: unknown; selected_index?: unknown; selectedIndex?: unknown };
    const questionId = String(row.question_id ?? row.questionId ?? '').trim();
    const selected = row.selected_index ?? row.selectedIndex;
    const selectedIndex = typeof selected === 'number' ? selected : Number(selected);
    if (!questionId) return { error: 'Each answer needs a question id' };
    if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
      return { error: 'selected_index must be 0, 1, 2, or 3' };
    }
    answers.push({ questionId, selectedIndex });
  }
  return answers;
}

function clampDuration(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.min(Math.round(parsed), 3 * 60 * 60);
}

function readinessJson(report: ReturnType<typeof summariseReadiness>) {
  return {
    attempt_count: report.attemptCount,
    topic_quiz_count: report.topicQuizCount,
    mock_exam_count: report.mockExamCount,
    mock_pass_count: report.mockPassCount,
    best_mock_score: report.bestMockScore,
    best_mock_correct: report.bestMockCorrect,
    last_attempt_at: report.lastAttemptAt ? report.lastAttemptAt.toISOString() : null,
    topic_accuracy: report.topicAccuracy.map((topic) => ({
      topic_id: topic.topicId,
      title: topic.title,
      correct: topic.correct,
      total: topic.total,
      accuracy_percent: topic.accuracyPercent,
    })),
    weak_topics: report.weakTopics.map((topic) => ({
      topic_id: topic.topicId,
      title: topic.title,
      accuracy_percent: topic.accuracyPercent,
    })),
    not_started_topics: report.notStartedTopics.map((topic) => ({
      topic_id: topic.topicId,
      title: topic.title,
    })),
    readiness: report.readiness,
    readiness_label: report.readinessLabel,
    cscs_ticket: report.cscsStatus
      ? {
          status: report.cscsStatus,
          expires_at: report.cscsExpiresAt ? report.cscsExpiresAt.toISOString() : null,
          days_until_expiry: report.cscsDaysUntilExpiry,
          card_number: report.cscsCardNumber,
        }
      : null,
    disclaimer: CSCS_REVISION_DISCLAIMER,
  };
}

export function createTrainingRouter(deps: TrainingDeps) {
  const store = deps.store;
  const now = deps.now ?? (() => new Date());
  const secret = deps.secret ?? trainingSecret();
  const router = Router();
  router.use(deps.authenticate);

  router.get('/topics', (req: AuthedRequest, res) => {
    if (!requireCompany(req, res)) return;
    res.json({
      disclaimer: CSCS_REVISION_DISCLAIMER,
      mock_question_count: MOCK_QUESTION_COUNT,
      mock_pass_mark: MOCK_PASS_CORRECT,
      mock_duration_seconds: MOCK_DURATION_SECONDS,
      topic_pass_percent: TOPIC_PASS_PERCENT,
      topics: TOPICS.map((topic) => ({
        id: topic.id,
        title: topic.title,
        summary: topic.summary,
        note_count: topic.notes.length,
        flashcard_count: topic.flashcards.length,
        question_count: topic.questions.length,
      })),
    });
  });

  router.get('/topics/:topicId', (req: AuthedRequest, res) => {
    if (!requireCompany(req, res)) return;
    const topic = getTopic(String(req.params.topicId));
    if (!topic) return res.status(404).json({ error: 'Topic not found' });
    const questions = topicQuestions(topic);
    res.json({
      id: topic.id,
      title: topic.title,
      summary: topic.summary,
      notes: topic.notes,
      flashcards: topic.flashcards,
      questions: questions.map(studyQuestion),
      pass_percent: TOPIC_PASS_PERCENT,
      disclaimer: CSCS_REVISION_DISCLAIMER,
    });
  });

  router.post('/mock/start', (req: AuthedRequest, res) => {
    const companyId = requireCompany(req, res);
    if (!companyId || !req.userId) return;
    const questionIds = selectMockQuestionIds(randomInt(1, 2_147_483_646));
    const questions = questionsByIds(questionIds);
    if (!questions) return res.status(500).json({ error: 'Could not build a mock paper' });
    const startedAt = now().getTime();
    const sessionToken = signMockSession(
      { v: 1, userId: req.userId, companyId, questionIds, startedAt },
      secret
    );
    res.json({
      session_token: sessionToken,
      duration_seconds: MOCK_DURATION_SECONDS,
      pass_mark: MOCK_PASS_CORRECT,
      question_count: MOCK_QUESTION_COUNT,
      questions: questions.map(publicQuestion),
      disclaimer: CSCS_REVISION_DISCLAIMER,
    });
  });

  router.post('/attempts', async (req: AuthedRequest, res) => {
    const companyId = requireCompany(req, res);
    if (!companyId || !req.userId) return;
    const mode = String(req.body?.mode ?? '').trim();
    if (mode !== 'TOPIC_QUIZ' && mode !== 'MOCK_EXAM') {
      return res.status(400).json({ error: 'mode must be TOPIC_QUIZ or MOCK_EXAM' });
    }
    const parsed = parseAnswers(req.body);
    if ('error' in parsed) return res.status(400).json({ error: parsed.error });

    if (mode === 'TOPIC_QUIZ') {
      const topicId = String(req.body?.topic_id ?? req.body?.topicId ?? '').trim();
      const topic = getTopic(topicId);
      if (!topic) return res.status(400).json({ error: 'topic_id is required for a topic quiz' });
      const questions = topicQuestions(topic);
      const allowed = new Set(questions.map((question) => question.id));
      if (parsed.some((answer) => !allowed.has(answer.questionId))) {
        return res.status(400).json({ error: 'Answers must belong to this topic' });
      }
      const scored = scoreQuestionSet(questions, parsed);
      const passed = isTopicPass(scored.correctCount, scored.totalQuestions);
      const saved = await store.trainingAttempt.create({
        data: {
          id: randomUUID(),
          companyId,
          userId: req.userId,
          mode: 'TOPIC_QUIZ',
          topicId: topic.id,
          totalQuestions: scored.totalQuestions,
          correctCount: scored.correctCount,
          scorePercent: scored.scorePercent,
          passed,
          durationSeconds: clampDuration(req.body?.duration_seconds ?? req.body?.durationSeconds),
          topicBreakdown: scored.topicBreakdown,
          createdAt: now(),
        },
      });
      return res.status(201).json(attemptJson(saved, { review: scored.review, overtime: false }));
    }

    const token = String(req.body?.session_token ?? req.body?.sessionToken ?? '').trim();
    const session = token ? verifyMockSession(token, secret) : null;
    if (!session) return res.status(400).json({ error: 'A valid mock session is required' });
    if (session.userId !== req.userId || session.companyId !== companyId) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (session.questionIds.length !== MOCK_QUESTION_COUNT) {
      return res.status(400).json({ error: 'Mock session is not a 50-question paper' });
    }
    const clock = now().getTime();
    if (session.startedAt > clock + 60_000) {
      return res.status(400).json({ error: 'Mock session clock is invalid' });
    }
    const elapsed = Math.max(0, Math.floor((clock - session.startedAt) / 1000));
    if (elapsed > MOCK_SESSION_MAX_AGE_SECONDS) {
      return res.status(400).json({ error: 'Mock session has expired. Start a new paper.' });
    }
    const questions = questionsByIds(session.questionIds);
    if (!questions || questions.length !== MOCK_QUESTION_COUNT) {
      return res.status(400).json({ error: 'Mock session questions are not valid' });
    }
    const paperIds = new Set(session.questionIds);
    if (parsed.some((answer) => !paperIds.has(answer.questionId))) {
      return res.status(400).json({ error: 'Answers must belong to this mock paper' });
    }
    const overtime = elapsed > MOCK_DURATION_SECONDS + MOCK_GRACE_SECONDS;
    const scored = scoreQuestionSet(questions, parsed);
    const passed = isMockPass(scored.correctCount, scored.totalQuestions, overtime);
    const saved = await store.trainingAttempt.create({
      data: {
        id: randomUUID(),
        companyId,
        userId: req.userId,
        mode: 'MOCK_EXAM',
        topicId: null,
        totalQuestions: scored.totalQuestions,
        correctCount: scored.correctCount,
        scorePercent: scored.scorePercent,
        passed,
        durationSeconds: elapsed,
        topicBreakdown: scored.topicBreakdown,
        createdAt: now(),
      },
    });
    return res.status(201).json(attemptJson(saved, { review: scored.review, overtime }));
  });

  router.get('/attempts', async (req: AuthedRequest, res) => {
    const companyId = requireCompany(req, res);
    if (!companyId || !req.userId) return;
    const rows = await store.trainingAttempt.findMany({
      where: { companyId, userId: req.userId },
      orderBy: { createdAt: 'desc' },
    });
    res.json(rows.map((row) => attemptJson(row)));
  });

  router.get('/readiness', async (req: AuthedRequest, res) => {
    const companyId = requireCompany(req, res);
    if (!companyId || !req.userId) return;
    const [attempts, tickets] = await Promise.all([
      store.trainingAttempt.findMany({
        where: { companyId, userId: req.userId },
        orderBy: { createdAt: 'desc' },
      }),
      store.staffTicket.findMany({
        where: {
          companyId,
          userId: { in: [req.userId] },
          ticketType: { equals: 'CSCS', mode: 'insensitive' },
        },
        select: { userId: true, cardNumber: true, expiresAt: true, ticketType: true },
      }),
    ]);
    res.json(readinessJson(summariseReadiness(toSnapshots(attempts), toTickets(tickets), now())));
  });

  router.get('/team', async (req: AuthedRequest, res) => {
    if (!isManager(req)) return res.status(403).json({ error: 'Forbidden' });
    const companyId = requireCompany(req, res);
    if (!companyId) return;
    const people = await store.user.findMany({
      where: {
        companyId,
        deletedAt: null,
        isActive: true,
        role: { in: TEAM_ROLES },
      },
      select: { id: true, firstName: true, lastName: true, email: true, role: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    const userIds = people.map((person) => person.id);
    let attempts: AttemptRecord[] = [];
    let tickets: Pick<TrainingTicketRow, 'userId' | 'cardNumber' | 'expiresAt' | 'ticketType'>[] = [];
    if (userIds.length > 0) {
      [attempts, tickets] = await Promise.all([
        store.trainingAttempt.findMany({
          where: { companyId, userId: { in: userIds } },
          orderBy: { createdAt: 'desc' },
        }),
        store.staffTicket.findMany({
          where: {
            companyId,
            userId: { in: userIds },
            ticketType: { equals: 'CSCS', mode: 'insensitive' },
          },
          select: { userId: true, cardNumber: true, expiresAt: true, ticketType: true },
        }),
      ]);
    }
    const attemptsByUser = new Map<string, AttemptRecord[]>();
    for (const attempt of attempts) {
      const list = attemptsByUser.get(attempt.userId) ?? [];
      list.push(attempt);
      attemptsByUser.set(attempt.userId, list);
    }
    const ticketsByUser = new Map<string, TrainingTicketRow[]>();
    for (const ticket of tickets) {
      const list = ticketsByUser.get(ticket.userId) ?? [];
      list.push({ ...ticket, companyId });
      ticketsByUser.set(ticket.userId, list);
    }

    const staff = people.map((person) => {
      const report = summariseReadiness(
        toSnapshots(attemptsByUser.get(person.id) ?? []),
        toTickets(ticketsByUser.get(person.id) ?? []),
        now()
      );
      return {
        user_id: person.id,
        name: `${person.firstName} ${person.lastName}`.trim(),
        email: person.email,
        role: person.role,
        attempt_count: report.attemptCount,
        last_active_at: report.lastAttemptAt ? report.lastAttemptAt.toISOString() : null,
        best_mock_score: report.bestMockScore,
        best_mock_correct: report.bestMockCorrect,
        mock_pass_count: report.mockPassCount,
        weak_topics: report.weakTopics.map((topic) => ({
          topic_id: topic.topicId,
          title: topic.title,
          accuracy_percent: topic.accuracyPercent,
        })),
        readiness: report.readiness,
        readiness_label: report.readinessLabel,
        cscs_status: report.cscsStatus,
        cscs_expires_at: report.cscsExpiresAt ? report.cscsExpiresAt.toISOString() : null,
      };
    });

    staff.sort((a, b) => readinessRank(a.readiness) - readinessRank(b.readiness) || a.name.localeCompare(b.name));

    res.json({
      disclaimer: CSCS_REVISION_DISCLAIMER,
      summary: {
        staff_count: staff.length,
        not_started_count: staff.filter((person) => person.readiness === 'not_started').length,
        revising_count: staff.filter((person) => person.readiness === 'revising').length,
        ready_to_book_count: staff.filter((person) => person.readiness === 'ready_to_book').length,
        card_in_date_count: staff.filter((person) => person.readiness === 'card_in_date').length,
        mock_pass_count: staff.reduce((sum, person) => sum + person.mock_pass_count, 0),
      },
      staff,
    });
  });

  return router;
}

function toSnapshots(attempts: AttemptRecord[]): AttemptSnapshot[] {
  return attempts.map((attempt) => ({
    mode: attempt.mode,
    scorePercent: attempt.scorePercent,
    correctCount: attempt.correctCount,
    passed: attempt.passed,
    topicBreakdown: attempt.topicBreakdown,
    createdAt: attempt.createdAt,
  }));
}

function toTickets(tickets: Pick<TrainingTicketRow, 'expiresAt' | 'cardNumber'>[]): CscsTicketSnapshot[] {
  return tickets.map((ticket) => ({ expiresAt: ticket.expiresAt, cardNumber: ticket.cardNumber }));
}

function readinessRank(state: string): number {
  if (state === 'ready_to_book') return 0;
  if (state === 'revising') return 1;
  if (state === 'not_started') return 2;
  return 3;
}
