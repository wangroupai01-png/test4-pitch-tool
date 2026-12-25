import { localDateKey, parseLocalDate } from './localDate';
import { getMidiNoteName } from './musicTheory';

export const skillGroups = {
  pitch: ['single_note_1', 'single_note_2'],
  interval: ['interval_basic', 'interval_advanced', 'complex_intervals'],
  chord: ['chord_basic', 'seventh_chords'],
  speed: ['speed_identify'],
  singing: ['pitch_basic', 'pitch_advanced', 'professional_sightsing'],
};

export type AbilityKey = keyof typeof skillGroups;
export type Abilities = Record<AbilityKey, number | null>;

interface Progress {
  lesson_id: string;
  best_score: number;
  completed_at: string | null;
}
interface Answer {
  target_value: string;
  question_type: string;
  attempts: number;
  correct: number;
}

const average = (scores: number[]) => scores.length
  ? Math.round(scores.reduce((total, value) => total + value, 0) / scores.length) : null;

export function calculateStats(
  progress: Progress[], lessons: { id: string; skill_id: string }[],
  answers: Answer[], logs: { xp_amount: number; created_at: string }[], now = new Date(),
) {
  const skills = new Map(lessons.map(item => [item.id, item.skill_id]));
  const finished = progress.filter(item => item.completed_at && Number.isFinite(item.best_score)
    && item.best_score >= 0 && item.best_score <= 100);
  const abilities = {} as Abilities;
  for (const key of Object.keys(skillGroups) as AbilityKey[]) {
    const relevant = finished.filter(item => skillGroups[key].includes(skills.get(item.lesson_id) || ''));
    abilities[key] = average(relevant.map(item => item.best_score));
  }
  const notes = answers.filter(a => a.question_type === 'note' && /^\d+$/.test(a.target_value)
    && Number(a.target_value) <= 127 && a.attempts > 0 && a.correct >= 0 && a.correct <= a.attempts)
    .map(a => ({
      midi: Number(a.target_value), noteName: getMidiNoteName(Number(a.target_value)),
      correctRate: Math.round(a.correct / a.attempts * 100), totalCount: a.attempts,
    })).sort((a, b) => a.midi - b.midi);

  const dayKeys = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(now);
    date.setDate(now.getDate() - 29 + i);
    return localDateKey(date);
  });
  const weekly = dayKeys.slice(-7).map(date => ({
    date,
    xp: logs.filter(row => localDateKey(parseLocalDate(row.created_at)) === date && Number.isFinite(row.xp_amount))
      .reduce((total, row) => total + row.xp_amount, 0),
  }));
  const trend = dayKeys.flatMap(date => {
    const scores = finished.filter(item => localDateKey(parseLocalDate(item.completed_at!)) === date)
      .map(item => item.best_score);
    return scores.length ? [{ date, score: average(scores)! }] : [];
  });
  return { abilities, notes, weekly, trend, overall: average(finished.map(item => item.best_score)) };
}
