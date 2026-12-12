import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { questionCount, questionsByIds, TOPICS, topicQuestions } from './bank';
import { CSCS_REVISION_DISCLAIMER, MOCK_PASS_CORRECT, MOCK_QUESTION_COUNT } from './constants';
import { selectMockQuestionIds } from './paper';
import { labelFor, summariseReadiness } from './readiness';
import { isMockPass, isTopicPass, scorePercent, scoreQuestionSet } from './score';
import { signMockSession, verifyMockSession } from './session';

const SECRET = 'training-test-secret';

describe('CSCS revision bank', () => {
  it('covers every syllabus area with original questions, notes, and flashcards', () => {
    assert.ok(questionCount() >= 70);
    assert.equal(TOPICS.length, 10);
    assert.equal(
      CSCS_REVISION_DISCLAIMER,
      'Independent UK construction HS&E revision aid — not affiliated with, endorsed by, or connected to CSCS or CITB.'
    );
    for (const topic of TOPICS) {
      assert.ok(topic.questions.length >= 7, topic.id);
      assert.ok(topic.notes.length >= 4, topic.id);
      assert.ok(topic.flashcards.length >= 3, topic.id);
      for (const question of topic.questions) {
        assert.equal(question.options.length, 4);
        assert.ok(question.explanation.length >= 40);
        assert.equal(question.options.filter((option) => option === question.options[question.correctIndex]).length, 1);
      }
    }
  });

  it('builds a 50-question mock with five questions from each topic', () => {
    for (const seed of [1, 2, 99, 123456]) {
      const ids = selectMockQuestionIds(seed);
      assert.equal(ids.length, MOCK_QUESTION_COUNT);
      assert.equal(new Set(ids).size, MOCK_QUESTION_COUNT);
      for (const topic of TOPICS) {
        const fromTopic = ids.filter((id) => topic.questions.some((question) => question.id === id));
        assert.equal(fromTopic.length, 5, topic.id);
      }
    }
  });
});

describe('CSCS pass marks', () => {
  it('passes a mock at 45 of 50 and fails at 44, even when the percentage looks high', () => {
    assert.equal(scorePercent(45, 50), 90);
    assert.equal(scorePercent(44, 50), 88);
    assert.equal(isMockPass(45, 50, false), true);
    assert.equal(isMockPass(50, 50, false), true);
    assert.equal(isMockPass(44, 50, false), false);
    assert.equal(isMockPass(45, 50, true), false);
    assert.equal(isMockPass(9, 10, false), false);
    assert.equal(MOCK_PASS_CORRECT, 45);
  });

  it('passes a topic quiz at 80 percent of the full set', () => {
    assert.equal(scorePercent(7, 8), 88);
    assert.equal(scorePercent(6, 8), 75);
    assert.equal(isTopicPass(7, 8), true);
    assert.equal(isTopicPass(6, 8), false);
    assert.equal(isTopicPass(4, 5), true);
  });

  it('counts a missing answer as wrong and explains the right one', () => {
    const topic = TOPICS[0]!;
    const questions = topicQuestions(topic);
    const first = questions[0]!;
    const scored = scoreQuestionSet(questions, [
      { questionId: first.id, selectedIndex: first.correctIndex },
    ]);
    assert.equal(scored.totalQuestions, questions.length);
    assert.equal(scored.correctCount, 1);
    const missed = scored.review.find((row) => row.questionId !== first.id);
    assert.ok(missed);
    assert.equal(missed?.correct, false);
    assert.equal(missed?.selectedIndex, null);
    assert.ok(missed && missed.explanation.length > 20);
  });
});

describe('mock session tokens', () => {
  it('rejects a token that has been altered', () => {
    const token = signMockSession(
      {
        v: 1,
        userId: 'user-1',
        companyId: 'company-1',
        questionIds: ['height-1'],
        startedAt: 1_700_000_000_000,
      },
      SECRET
    );
    assert.ok(verifyMockSession(token, SECRET));
    assert.equal(verifyMockSession(`${token}x`, SECRET), null);
    assert.equal(verifyMockSession(token, 'other-secret'), null);
    const [body, sig] = token.split('.');
    const flipped = `${body!.slice(0, -2)}aa.${sig}`;
    assert.equal(verifyMockSession(flipped, SECRET), null);
  });
});

describe('readiness summary', () => {
  it('marks a worker ready to book only after a mock pass, and keeps a current card separate', () => {
    const now = new Date('2026-06-01T00:00:00.000Z');
    const fresh = summariseReadiness([], [], now);
    assert.equal(fresh.readiness, 'not_started');
    assert.equal(fresh.weakTopics.length, 0);

    const revising = summariseReadiness(
      [
        {
          mode: 'MOCK_EXAM',
          scorePercent: 88,
          correctCount: 44,
          passed: false,
          topicBreakdown: [
            { topicId: 'ppe', topicTitle: 'PPE', correct: 1, total: 5, accuracyPercent: 20 },
          ],
          createdAt: new Date('2026-05-01T00:00:00.000Z'),
        },
      ],
      [],
      now
    );
    assert.equal(revising.readiness, 'revising');
    assert.equal(revising.bestMockScore, 88);
    assert.equal(revising.mockPassCount, 0);
    assert.equal(revising.weakTopics[0]?.topicId, 'ppe');

    const ready = summariseReadiness(
      [
        {
          mode: 'MOCK_EXAM',
          scorePercent: 90,
          correctCount: 45,
          passed: true,
          topicBreakdown: [],
          createdAt: new Date('2026-05-02T00:00:00.000Z'),
        },
      ],
      [{ expiresAt: new Date('2026-05-01T00:00:00.000Z'), cardNumber: 'OLD' }],
      now
    );
    assert.equal(ready.readiness, 'ready_to_book');
    assert.equal(ready.cscsStatus, 'expired');
    assert.match(ready.readinessLabel, /Ready to book/);

    const card = summariseReadiness(
      [],
      [{ expiresAt: new Date('2027-01-01T00:00:00.000Z'), cardNumber: 'CSCS-9' }],
      now
    );
    assert.equal(card.readiness, 'card_in_date');
    assert.equal(card.cscsCardNumber, 'CSCS-9');
    assert.equal(labelFor('card_in_date', 'valid').includes('in date'), true);
  });

  it('uses the CSCS card with the latest expiry when a worker has more than one', () => {
    const now = new Date('2026-06-01T00:00:00.000Z');
    const report = summariseReadiness(
      [],
      [
        { expiresAt: new Date('2020-01-01T00:00:00.000Z'), cardNumber: 'OLD' },
        { expiresAt: new Date('2028-01-01T00:00:00.000Z'), cardNumber: 'NEW' },
      ],
      now
    );
    assert.equal(report.cscsCardNumber, 'NEW');
    assert.equal(report.cscsStatus, 'valid');
  });
});

describe('question lookup', () => {
  it('refuses a paper that repeats a question or names one that does not exist', () => {
    const id = TOPICS[0]!.questions[0]!.id;
    assert.equal(questionsByIds([id, id]), null);
    assert.equal(questionsByIds([id, 'not-a-real-question']), null);
    assert.equal(questionsByIds([id])?.[0]?.id, id);
  });
});
