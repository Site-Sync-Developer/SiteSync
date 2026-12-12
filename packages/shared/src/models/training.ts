export const CSCS_REVISION_DISCLAIMER =
  'Independent UK construction HS&E revision aid — not affiliated with, endorsed by, or connected to CSCS or CITB.';

export type TrainingMode = 'TOPIC_QUIZ' | 'MOCK_EXAM';

export type ReadinessState = 'not_started' | 'revising' | 'ready_to_book' | 'card_in_date';

export interface TrainingTopicSummary {
  id: string;
  title: string;
  summary: string;
  note_count: number;
  flashcard_count: number;
  question_count: number;
}

export interface TrainingCatalogue {
  disclaimer: string;
  mock_question_count: number;
  mock_pass_mark: number;
  mock_duration_seconds: number;
  topic_pass_percent: number;
  topics: TrainingTopicSummary[];
}

export interface TrainingFlashcard {
  front: string;
  back: string;
}

export interface StudyQuestion {
  id: string;
  topic_id: string;
  topic_title: string;
  prompt: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface MockQuestion {
  id: string;
  topic_id: string;
  topic_title: string;
  prompt: string;
  options: string[];
}

export interface TrainingTopicDetail {
  id: string;
  title: string;
  summary: string;
  notes: string[];
  flashcards: TrainingFlashcard[];
  questions: StudyQuestion[];
  pass_percent: number;
  disclaimer: string;
}

export interface MockPaper {
  session_token: string;
  duration_seconds: number;
  pass_mark: number;
  question_count: number;
  questions: MockQuestion[];
  disclaimer: string;
}

export interface TrainingAnswer {
  question_id: string;
  selected_index: number;
}

export interface TrainingReviewRow {
  question_id: string;
  topic_id: string;
  topic_title: string;
  prompt: string;
  options: string[];
  selected_index: number | null;
  correct_index: number;
  explanation: string;
  correct: boolean;
}

export interface TopicBreakdown {
  topicId: string;
  topicTitle: string;
  correct: number;
  total: number;
  accuracyPercent: number;
}

export interface TrainingAttempt {
  id: string;
  company_id: string;
  user_id: string;
  mode: TrainingMode;
  topic_id: string | null;
  total_questions: number;
  correct_count: number;
  score_percent: number;
  passed: boolean;
  duration_seconds: number | null;
  topic_breakdown: TopicBreakdown[];
  created_at: string;
  review?: TrainingReviewRow[];
  overtime?: boolean;
}

export interface TrainingAttemptPayload {
  mode: TrainingMode;
  topic_id?: string;
  session_token?: string;
  duration_seconds?: number;
  answers: TrainingAnswer[];
}

export interface WeakTopic {
  topic_id: string;
  title: string;
  accuracy_percent: number;
}

export interface TrainingReadiness {
  attempt_count: number;
  topic_quiz_count: number;
  mock_exam_count: number;
  mock_pass_count: number;
  best_mock_score: number | null;
  best_mock_correct: number | null;
  last_attempt_at: string | null;
  topic_accuracy: {
    topic_id: string;
    title: string;
    correct: number;
    total: number;
    accuracy_percent: number;
  }[];
  weak_topics: WeakTopic[];
  not_started_topics: { topic_id: string; title: string }[];
  readiness: ReadinessState;
  readiness_label: string;
  cscs_ticket: {
    status: 'valid' | 'expiring' | 'expired';
    expires_at: string | null;
    days_until_expiry: number | null;
    card_number: string | null;
  } | null;
  disclaimer: string;
}

export interface TeamTrainingMember {
  user_id: string;
  name: string;
  email: string;
  role: string;
  attempt_count: number;
  last_active_at: string | null;
  best_mock_score: number | null;
  best_mock_correct: number | null;
  mock_pass_count: number;
  weak_topics: WeakTopic[];
  readiness: ReadinessState;
  readiness_label: string;
  cscs_status: 'valid' | 'expiring' | 'expired' | null;
  cscs_expires_at: string | null;
}

export interface TeamTrainingOverview {
  disclaimer: string;
  summary: {
    staff_count: number;
    not_started_count: number;
    revising_count: number;
    ready_to_book_count: number;
    card_in_date_count: number;
    mock_pass_count: number;
  };
  staff: TeamTrainingMember[];
}

export function readinessColor(state: ReadinessState): string {
  if (state === 'ready_to_book') return '#2e7d32';
  if (state === 'card_in_date') return '#1565c0';
  if (state === 'revising') return '#ef6c00';
  return '#757575';
}

export function readinessTitle(state: ReadinessState): string {
  if (state === 'ready_to_book') return 'Ready to book';
  if (state === 'card_in_date') return 'Card in date';
  if (state === 'revising') return 'Revising';
  return 'Not started';
}

export function formatMockScore(score: number | null, correct: number | null): string {
  if (score == null) return 'No mock yet';
  if (correct == null) return `${score}%`;
  return `${score}% (${correct}/50)`;
}

export function formatTrainingWhen(iso: string | null): string {
  if (!iso) return 'No attempts yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'No attempts yet';
  return date.toLocaleString();
}
