import './testEnv';
import assert from 'node:assert/strict';
import { createServer } from 'http';
import express from 'express';
import { describe, it } from 'node:test';
import { authMiddleware, type AuthedRequest } from '../middleware/auth';
import { questionsByIds, TOPICS, topicQuestions } from '../lib/cscsTraining/bank';
import { MOCK_DURATION_SECONDS, MOCK_GRACE_SECONDS, MOCK_QUESTION_COUNT } from '../lib/cscsTraining/constants';
import { selectMockQuestionIds } from '../lib/cscsTraining/paper';
import { signMockSession } from '../lib/cscsTraining/session';
import type { SubmittedAnswer } from '../lib/cscsTraining/types';
import {
  createTrainingRouter,
  type AttemptRecord,
  type TrainingStore,
  type TrainingTicketRow,
  type TrainingUserRow,
} from './trainingRouter';

const SECRET = 'training-test-secret';
const NOW = new Date('2026-06-15T12:00:00.000Z');

type Actor = {
  userId: string;
  userRole: 'staff' | 'supervisor' | 'admin' | 'superadmin';
  membershipRole?: 'staff' | 'supervisor' | 'admin';
  companyId?: string;
};

function memoryStore(seed?: { users?: TrainingUserRow[]; tickets?: TrainingTicketRow[] }) {
  const attempts: AttemptRecord[] = [];
  const users = seed?.users ?? [];
  const tickets = seed?.tickets ?? [];
  const store: TrainingStore = {
    trainingAttempt: {
      async create({ data }) {
        const row: AttemptRecord = {
          ...data,
          topicBreakdown: data.topicBreakdown,
          createdAt: data.createdAt ?? NOW,
        };
        attempts.push(row);
        return row;
      },
      async findMany({ where }) {
        return attempts
          .filter((row) => row.companyId === where.companyId)
          .filter((row) => {
            if (!where.userId) return true;
            if (typeof where.userId === 'string') return row.userId === where.userId;
            return where.userId.in.includes(row.userId);
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      },
    },
    user: {
      async findMany({ where }) {
        return users
          .filter((user) => user.companyId === where.companyId)
          .filter((user) => user.deletedAt === null && user.isActive)
          .filter((user) => where.role.in.includes(user.role))
          .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
          .map((user) => ({
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            role: user.role,
          }));
      },
    },
    staffTicket: {
      async findMany({ where }) {
        const wanted = where.ticketType.equals.toLowerCase();
        return tickets
          .filter((ticket) => ticket.companyId === where.companyId)
          .filter((ticket) => where.userId.in.includes(ticket.userId))
          .filter((ticket) => ticket.ticketType.toLowerCase() === wanted)
          .map((ticket) => ({
            userId: ticket.userId,
            cardNumber: ticket.cardNumber,
            expiresAt: ticket.expiresAt,
            ticketType: ticket.ticketType,
          }));
      },
    },
  };
  return { store, attempts };
}

function appFor(actor: Actor | null, store: TrainingStore, authenticateReal = false) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/training',
    createTrainingRouter({
      store,
      secret: SECRET,
      now: () => NOW,
      authenticate: authenticateReal
        ? authMiddleware
        : (req, res, next) => {
            if (!actor) return res.status(401).json({ error: 'Missing or invalid authorization' });
            const authed = req as AuthedRequest;
            authed.userId = actor.userId;
            authed.userRole = actor.userRole;
            authed.membershipRole = actor.membershipRole ?? (actor.userRole === 'superadmin' ? undefined : actor.userRole);
            authed.companyId = actor.companyId;
            next();
          },
    })
  );
  return app;
}

async function withServer(app: express.Express, run: (base: string) => Promise<void>) {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

function answersFor(ids: string[], wrongCount = 0): SubmittedAnswer[] {
  const questions = questionsByIds(ids);
  assert.ok(questions);
  return questions.map((question, index) => ({
    questionId: question.id,
    selectedIndex: index < wrongCount ? (question.correctIndex + 1) % 4 : question.correctIndex,
  }));
}

function paperIds(): string[] {
  return selectMockQuestionIds(42);
}

describe('training routes', () => {
  it('rejects anonymous callers and bad tokens before any company data is read', async () => {
    const { store } = memoryStore();
    const app = appFor(null, store, true);
    await withServer(app, async (base) => {
      const missing = await fetch(`${base}/api/training/topics`);
      assert.equal(missing.status, 401);
      const bad = await fetch(`${base}/api/training/topics`, { headers: { authorization: 'Bearer not-a-token' } });
      assert.equal(bad.status, 401);
    });
  });

  it('serves study material and keeps the mock paper free of answers', async () => {
    const { store } = memoryStore();
    const app = appFor({ userId: 'u1', userRole: 'staff', companyId: 'c1' }, store);
    await withServer(app, async (base) => {
      const list = await fetch(`${base}/api/training/topics`);
      assert.equal(list.status, 200);
      const catalogue = (await list.json()) as { disclaimer: string; topics: { id: string }[]; mock_pass_mark: number };
      assert.match(catalogue.disclaimer, /not affiliated with, endorsed by, or connected to CSCS or CITB/);
      assert.equal(catalogue.topics.length, 10);
      assert.equal(catalogue.mock_pass_mark, 45);

      const topic = await fetch(`${base}/api/training/topics/ppe`);
      const study = (await topic.json()) as { questions: { correct_index: number; explanation: string }[] };
      assert.equal(topic.status, 200);
      assert.equal(study.questions.length >= 7, true);
      assert.equal(typeof study.questions[0]?.explanation, 'string');

      const missing = await fetch(`${base}/api/training/topics/not-a-topic`);
      assert.equal(missing.status, 404);

      const started = await fetch(`${base}/api/training/mock/start`, { method: 'POST' });
      const paper = (await started.json()) as { questions: Record<string, unknown>[]; question_count: number };
      assert.equal(started.status, 200);
      assert.equal(paper.question_count, MOCK_QUESTION_COUNT);
      assert.equal(paper.questions.length, 50);
      assert.equal('correct_index' in paper.questions[0]!, false);
      assert.equal('explanation' in paper.questions[0]!, false);
    });
  });

  it('scores a topic quiz on the server and ignores a client-supplied pass', async () => {
    const { store, attempts } = memoryStore();
    const app = appFor({ userId: 'u1', userRole: 'staff', companyId: 'c1' }, store);
    const topic = TOPICS.find((item) => item.id === 'manual-handling')!;
    const questions = topicQuestions(topic);
    await withServer(app, async (base) => {
      const fail = await fetch(`${base}/api/training/attempts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'TOPIC_QUIZ',
          topic_id: topic.id,
          company_id: 'someone-else',
          user_id: 'someone-else',
          score_percent: 100,
          passed: true,
          answers: answersFor(questions.map((question) => question.id), 2),
        }),
      });
      const failedBody = (await fail.json()) as { passed: boolean; correct_count: number; score_percent: number; company_id: string; user_id: string };
      assert.equal(fail.status, 201);
      assert.equal(failedBody.correct_count, questions.length - 2);
      assert.equal(failedBody.passed, false);
      assert.equal(failedBody.score_percent, 75);
      assert.equal(failedBody.company_id, 'c1');
      assert.equal(failedBody.user_id, 'u1');

      const pass = await fetch(`${base}/api/training/attempts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'TOPIC_QUIZ',
          topic_id: topic.id,
          answers: answersFor(questions.map((question) => question.id), 1),
        }),
      });
      const passedBody = (await pass.json()) as { passed: boolean; score_percent: number };
      assert.equal(passedBody.passed, true);
      assert.equal(passedBody.score_percent, 88);
    });
    assert.equal(attempts.every((row) => row.companyId === 'c1' && row.userId === 'u1'), true);
  });

  it('passes a 45/50 mock inside the time limit and fails 44/50 or an overtime 45', async () => {
    const { store } = memoryStore();
    const actor: Actor = { userId: 'u1', userRole: 'staff', companyId: 'c1' };
    const app = appFor(actor, store);
    const ids = paperIds();
    await withServer(app, async (base) => {
      const submit = (startedAt: number, wrongCount: number) =>
        fetch(`${base}/api/training/attempts`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            mode: 'MOCK_EXAM',
            session_token: signMockSession(
              { v: 1, userId: 'u1', companyId: 'c1', questionIds: ids, startedAt },
              SECRET
            ),
            score_percent: 100,
            passed: true,
            answers: answersFor(ids, wrongCount),
          }),
        });

      const pass = await submit(NOW.getTime() - 20 * 60 * 1000, 5);
      const passBody = (await pass.json()) as { passed: boolean; correct_count: number; score_percent: number; overtime: boolean };
      assert.equal(pass.status, 201);
      assert.equal(passBody.correct_count, 45);
      assert.equal(passBody.score_percent, 90);
      assert.equal(passBody.passed, true);
      assert.equal(passBody.overtime, false);

      const withinGrace = await submit(NOW.getTime() - (MOCK_DURATION_SECONDS + 30) * 1000, 0);
      assert.equal(((await withinGrace.json()) as { passed: boolean }).passed, true);

      const short = await submit(NOW.getTime() - 10 * 60 * 1000, 6);
      const shortBody = (await short.json()) as { passed: boolean; correct_count: number; score_percent: number };
      assert.equal(shortBody.correct_count, 44);
      assert.equal(shortBody.score_percent, 88);
      assert.equal(shortBody.passed, false);

      const late = await submit(NOW.getTime() - (MOCK_DURATION_SECONDS + MOCK_GRACE_SECONDS + 5) * 1000, 0);
      const lateBody = (await late.json()) as { passed: boolean; score_percent: number; overtime: boolean };
      assert.equal(lateBody.score_percent, 100);
      assert.equal(lateBody.overtime, true);
      assert.equal(lateBody.passed, false);

      const otherCompany = await fetch(`${base}/api/training/attempts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'MOCK_EXAM',
          session_token: signMockSession(
            { v: 1, userId: 'u1', companyId: 'c2', questionIds: ids, startedAt: NOW.getTime() },
            SECRET
          ),
          answers: answersFor(ids, 0),
        }),
      });
      assert.equal(otherCompany.status, 403);

      const forged = await fetch(`${base}/api/training/attempts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'MOCK_EXAM', session_token: 'nope.nope', answers: [] }),
      });
      assert.equal(forged.status, 400);
    });
  });

  it('keeps attempt history inside the caller’s company and user', async () => {
    const { store } = memoryStore();
    const anne = appFor({ userId: 'anne', userRole: 'staff', companyId: 'c1' }, store);
    const ben = appFor({ userId: 'ben', userRole: 'staff', companyId: 'c1' }, store);
    const topic = TOPICS[0]!;
    await withServer(anne, async (base) => {
      const saved = await fetch(`${base}/api/training/attempts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'TOPIC_QUIZ',
          topic_id: topic.id,
          answers: answersFor(topic.questions.map((question) => question.id)),
        }),
      });
      assert.equal(saved.status, 201);
      const own = (await (await fetch(`${base}/api/training/attempts`)).json()) as { user_id: string }[];
      assert.equal(own.length, 1);
      assert.equal(own[0]?.user_id, 'anne');
    });
    await withServer(ben, async (base) => {
      const own = (await (await fetch(`${base}/api/training/attempts`)).json()) as unknown[];
      assert.equal(own.length, 0);
      const team = await fetch(`${base}/api/training/team`);
      assert.equal(team.status, 403);
    });
  });

  it('gives managers a company-scoped readiness overview and links CSCS cards', async () => {
    const { store } = memoryStore({
      users: [
        user('anne', 'c1', 'staff', 'Anne', 'Adams'),
        user('ben', 'c1', 'staff', 'Ben', 'Brown'),
        user('cara', 'c2', 'staff', 'Cara', 'Cole'),
        user('left', 'c1', 'staff', 'Left', 'Leaver', { deletedAt: NOW }),
      ],
      tickets: [
        {
          userId: 'ben',
          companyId: 'c1',
          ticketType: 'cscs',
          cardNumber: 'B-1',
          expiresAt: new Date('2027-01-01T00:00:00.000Z'),
        },
        {
          userId: 'cara',
          companyId: 'c2',
          ticketType: 'CSCS',
          cardNumber: 'C-1',
          expiresAt: new Date('2027-01-01T00:00:00.000Z'),
        },
      ],
    });
    const anneApp = appFor({ userId: 'anne', userRole: 'staff', companyId: 'c1' }, store);
    const ids = paperIds();
    await withServer(anneApp, async (base) => {
      await fetch(`${base}/api/training/attempts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'MOCK_EXAM',
          session_token: signMockSession(
            { v: 1, userId: 'anne', companyId: 'c1', questionIds: ids, startedAt: NOW.getTime() - 1000 },
            SECRET
          ),
          answers: answersFor(ids, 0),
        }),
      });
      const mine = (await (await fetch(`${base}/api/training/readiness`)).json()) as {
        readiness: string;
        mock_pass_count: number;
        best_mock_score: number;
      };
      assert.equal(mine.readiness, 'ready_to_book');
      assert.equal(mine.mock_pass_count, 1);
      assert.equal(mine.best_mock_score, 100);
    });

    const manager = appFor({ userId: 'boss', userRole: 'admin', companyId: 'c1' }, store);
    await withServer(manager, async (base) => {
      const body = (await (await fetch(`${base}/api/training/team`)).json()) as {
        staff: { user_id: string; readiness: string; cscs_status: string | null; mock_pass_count: number }[];
      };
      const idsOnTeam = body.staff.map((person) => person.user_id).sort();
      assert.deepEqual(idsOnTeam, ['anne', 'ben']);
      assert.equal(body.staff.find((person) => person.user_id === 'anne')?.readiness, 'ready_to_book');
      assert.equal(body.staff.find((person) => person.user_id === 'ben')?.readiness, 'card_in_date');
      assert.equal(body.staff.find((person) => person.user_id === 'ben')?.cscs_status, 'valid');
    });

    const otherCompany = appFor({ userId: 'boss2', userRole: 'admin', companyId: 'c2' }, store);
    await withServer(otherCompany, async (base) => {
      const body = (await (await fetch(`${base}/api/training/team`)).json()) as { staff: { user_id: string }[] };
      assert.deepEqual(
        body.staff.map((person) => person.user_id),
        ['cara']
      );
    });

    const floating = appFor({ userId: 'root', userRole: 'superadmin' }, store);
    await withServer(floating, async (base) => {
      const response = await fetch(`${base}/api/training/team`);
      assert.equal(response.status, 400);
    });
  });
});

function user(
  id: string,
  companyId: string,
  role: string,
  firstName: string,
  lastName: string,
  extra?: Partial<TrainingUserRow>
): TrainingUserRow {
  return {
    id,
    companyId,
    role,
    firstName,
    lastName,
    email: `${id}@example.test`,
    isActive: true,
    deletedAt: null,
    ...extra,
  };
}
