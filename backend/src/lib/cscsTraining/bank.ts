import {
  firePrevention,
  hazardousSubstances,
  manualHandling,
  personalProtectiveEquipment,
  workingAtHeight,
} from './topicsA';
import { accidentReporting, electricalAndTools, excavations, plantAndVehicles, siteSafety } from './topicsB';
import type { ScoredQuestion, TrainingQuestion, TrainingTopic } from './types';

export const TOPICS: TrainingTopic[] = [
  workingAtHeight,
  personalProtectiveEquipment,
  firePrevention,
  manualHandling,
  hazardousSubstances,
  siteSafety,
  excavations,
  plantAndVehicles,
  electricalAndTools,
  accidentReporting,
];

export function assertTrainingBank(topics: TrainingTopic[] = TOPICS): void {
  if (topics.length < 10) {
    throw new Error(`Expected at least 10 HS&E topics, found ${topics.length}`);
  }
  const topicIds = new Set<string>();
  const questionIds = new Set<string>();
  let questionCount = 0;
  for (const topic of topics) {
    if (topicIds.has(topic.id)) throw new Error(`Duplicate topic id ${topic.id}`);
    topicIds.add(topic.id);
    if (!topic.title.trim() || !topic.summary.trim()) throw new Error(`Topic ${topic.id} needs a title and summary`);
    if (topic.notes.length < 4) throw new Error(`Topic ${topic.id} needs study notes`);
    if (topic.flashcards.length < 3) throw new Error(`Topic ${topic.id} needs flashcards`);
    if (topic.questions.length < 7) throw new Error(`Topic ${topic.id} needs at least 7 questions`);
    for (const card of topic.flashcards) {
      if (!card.front.trim() || !card.back.trim()) throw new Error(`Blank flashcard in ${topic.id}`);
    }
    for (const question of topic.questions) {
      questionCount += 1;
      if (questionIds.has(question.id)) throw new Error(`Duplicate question id ${question.id}`);
      questionIds.add(question.id);
      assertQuestion(topic.id, question);
    }
  }
  if (questionCount < 70) throw new Error(`Expected at least 70 questions, found ${questionCount}`);
}

function assertQuestion(topicId: string, question: TrainingQuestion): void {
  if (question.options.length !== 4) throw new Error(`${question.id} must have 4 options`);
  const unique = new Set(question.options.map((option) => option.trim()));
  if (unique.size !== 4) throw new Error(`${question.id} has duplicate options`);
  if (question.correctIndex < 0 || question.correctIndex > 3) {
    throw new Error(`${question.id} has an invalid correct answer`);
  }
  if (question.explanation.trim().length < 40) {
    throw new Error(`${question.id} explanation is too short`);
  }
  if (!question.prompt.trim()) throw new Error(`${question.id} has no prompt`);
  if (!topicId) throw new Error(`${question.id} has no topic`);
}

assertTrainingBank();

const questionIndex = new Map<string, ScoredQuestion>();
for (const topic of TOPICS) {
  for (const question of topic.questions) {
    questionIndex.set(question.id, {
      ...question,
      topicId: topic.id,
      topicTitle: topic.title,
    });
  }
}

export function getTopic(id: string): TrainingTopic | undefined {
  return TOPICS.find((topic) => topic.id === id);
}

export function topicQuestions(topic: TrainingTopic): ScoredQuestion[] {
  return topic.questions.map((question) => ({
    ...question,
    topicId: topic.id,
    topicTitle: topic.title,
  }));
}

/** Returns the questions in the requested order, or null if any id is unknown or repeated. */
export function questionsByIds(ids: string[]): ScoredQuestion[] | null {
  if (new Set(ids).size !== ids.length) return null;
  const rows: ScoredQuestion[] = [];
  for (const id of ids) {
    const question = questionIndex.get(id);
    if (!question) return null;
    rows.push(question);
  }
  return rows;
}

export function questionCount(): number {
  return questionIndex.size;
}
