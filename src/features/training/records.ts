import { useEffect, useState } from 'react';

export type TrainingRecord = {
  lessonId: string;
  lessonName: string;
  skillId: string;
  at: number;
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  wrong: number[];
  review?: boolean;
  minutes?: number;
};
const PREFIX = 'melody-training-v1:';
const CHANGE = 'melody:training-records';
const scopePrefix = (scope: string) => `${PREFIX}${encodeURIComponent(scope || 'guest')}:`;

export const normalizeTrainingRecord = (value: unknown): TrainingRecord | null => {
  if (!value || typeof value !== 'object') return null;
  const record = value as TrainingRecord;
  if (
    ![record.lessonId, record.lessonName, record.skillId].every(
      (item) => typeof item === 'string' && item.length > 0 && item.length <= 300,
    )
  )
    return null;
  if (
    !Number.isFinite(record.at) ||
    record.at <= 0 ||
    !Number.isFinite(record.score) ||
    record.score < 0 ||
    record.score > 100 ||
    typeof record.passed !== 'boolean'
  )
    return null;
  if (
    !Number.isInteger(record.total) ||
    record.total < 1 ||
    !Number.isInteger(record.correct) ||
    record.correct < 0 ||
    record.correct > record.total ||
    !Array.isArray(record.wrong)
  )
    return null;
  const wrong = [
    ...new Set(
      record.wrong.filter(
        (index) => Number.isInteger(index) && index >= 0 && (record.review || index < record.total),
      ),
    ),
  ].sort((a, b) => a - b);
  return {
    lessonId: record.lessonId,
    lessonName: record.lessonName,
    skillId: record.skillId,
    at: record.at,
    score: record.score,
    passed: record.passed,
    correct: record.correct,
    total: record.total,
    wrong: record.skillId === 'challenge-30' ? [] : wrong,
    ...(record.review ? { review: true } : {}),
    ...(Number.isFinite(record.minutes) && record.minutes! >= 0 ? { minutes: record.minutes } : {}),
  };
};

export function recordTraining(scope: string, record: TrainingRecord): boolean {
  const safe = normalizeTrainingRecord(record);
  if (!safe) return false;
  try {
    // One key per completion prevents two tabs from replacing the whole history.
    const key = `${scopePrefix(scope)}${encodeURIComponent(safe.lessonId)}:${safe.at}:${safe.review ? 'review' : 'lesson'}`;
    localStorage.setItem(key, JSON.stringify(safe));
    window.dispatchEvent(new Event(CHANGE));
    return true;
  } catch {
    return false;
  }
}

export function readTraining(scope: string): TrainingRecord[] {
  try {
    const prefix = scopePrefix(scope);
    const records: TrainingRecord[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      try {
        const record = normalizeTrainingRecord(JSON.parse(localStorage.getItem(key)!));
        if (record) records.push(record);
      } catch {
        /* A damaged item does not hide the remaining history. */
      }
    }
    return records.sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

export function mistakeIndices(scope: string, lessonId: string): number[] {
  if (lessonId.startsWith('challenge-30-')) return [];
  // A focused review contains the whole outstanding set, using original indices.
  // Its remaining wrong indices replace that set without completing the lesson.
  return (
    readTraining(scope).find((record) => record.lessonId === lessonId && record.skillId !== 'challenge-30')
      ?.wrong ?? []
  );
}

export function bestLessons(scope: string): Record<string, number> {
  const best: Record<string, number> = Object.create(null);
  for (const record of readTraining(scope)) {
    if (
      !record.passed ||
      record.review ||
      record.skillId === 'challenge-30' ||
      record.lessonId.startsWith('challenge-30-')
    )
      continue;
    best[record.lessonId] = Math.max(best[record.lessonId] ?? 0, record.score);
  }
  return best;
}

export function useTraining(scope: string): TrainingRecord[] {
  const [snapshot, setSnapshot] = useState(() => ({ scope, records: readTraining(scope) }));
  useEffect(() => {
    const refresh = () => setSnapshot({ scope, records: readTraining(scope) });
    const storage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith(scopePrefix(scope))) refresh();
    };
    refresh();
    window.addEventListener(CHANGE, refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(CHANGE, refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', storage);
    };
  }, [scope]);
  return snapshot.scope === scope ? snapshot.records : readTraining(scope);
}
