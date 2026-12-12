/** Shown in the Staff and Admin training screens. Keep this sentence unchanged. */
export const CSCS_REVISION_DISCLAIMER =
  'Independent UK construction HS&E revision aid — not affiliated with, endorsed by, or connected to CSCS or CITB.';

export const MOCK_QUESTION_COUNT = 50;
export const MOCK_PER_TOPIC = 5;
export const MOCK_PASS_CORRECT = 45;
export const MOCK_DURATION_SECONDS = 45 * 60;
/** Network slack after the 45-minute clock. Beyond this, a high score is not a pass. */
export const MOCK_GRACE_SECONDS = 60;
/** Submissions older than this are rejected rather than stored. */
export const MOCK_SESSION_MAX_AGE_SECONDS = 3 * 60 * 60;
export const TOPIC_PASS_PERCENT = 80;
export const WEAK_TOPIC_PERCENT = 80;
/** Ignore a topic in the weak list until the person has seen at least this many questions. */
export const WEAK_TOPIC_MIN_QUESTIONS = 4;

export type ReadinessState = 'not_started' | 'revising' | 'ready_to_book' | 'card_in_date';
