import { MOCK_PER_TOPIC, MOCK_QUESTION_COUNT } from './constants';
import { TOPICS } from './bank';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed: number, salt: string): number {
  let h = seed >>> 0;
  for (let i = 0; i < salt.length; i += 1) {
    h ^= salt.charCodeAt(i);
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const rng = mulberry32(seed || 1);
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = copy[i];
    copy[i] = copy[j]!;
    copy[j] = swap!;
  }
  return copy;
}

/** Five questions from every topic, then shuffled, so a paper always covers the syllabus. */
export function selectMockQuestionIds(seed: number): string[] {
  const picked: string[] = [];
  for (const topic of TOPICS) {
    const shuffled = seededShuffle(topic.questions, hashSeed(seed, topic.id));
    picked.push(...shuffled.slice(0, MOCK_PER_TOPIC).map((question) => question.id));
  }
  const paper = seededShuffle(picked, seed || 1);
  if (paper.length !== MOCK_QUESTION_COUNT) {
    throw new Error(`Mock paper built ${paper.length} questions, expected ${MOCK_QUESTION_COUNT}`);
  }
  return paper;
}
