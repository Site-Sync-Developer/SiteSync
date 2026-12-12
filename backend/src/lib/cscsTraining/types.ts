export type CorrectIndex = 0 | 1 | 2 | 3;

export type TrainingQuestion = {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: CorrectIndex;
  explanation: string;
};

export type TrainingFlashcard = {
  front: string;
  back: string;
};

export type TrainingTopic = {
  id: string;
  title: string;
  summary: string;
  notes: string[];
  flashcards: TrainingFlashcard[];
  questions: TrainingQuestion[];
};

export type ScoredQuestion = TrainingQuestion & {
  topicId: string;
  topicTitle: string;
};

export type SubmittedAnswer = {
  questionId: string;
  selectedIndex: number;
};

export type TopicBreakdownRow = {
  topicId: string;
  topicTitle: string;
  correct: number;
  total: number;
  accuracyPercent: number;
};

export type ReviewRow = {
  questionId: string;
  topicId: string;
  topicTitle: string;
  prompt: string;
  options: [string, string, string, string];
  selectedIndex: number | null;
  correctIndex: CorrectIndex;
  explanation: string;
  correct: boolean;
};

export type ScoreResult = {
  correctCount: number;
  totalQuestions: number;
  scorePercent: number;
  topicBreakdown: TopicBreakdownRow[];
  review: ReviewRow[];
};
