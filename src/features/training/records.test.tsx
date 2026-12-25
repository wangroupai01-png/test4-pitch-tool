import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { bestLessons, mistakeIndices, readTraining, recordTraining, useTraining } from './records';
import type { TrainingRecord } from './records';
const lesson = (extra: Partial<TrainingRecord> = {}): TrainingRecord => ({
  lessonId: 'single-note-1',
  lessonName: '单音训练',
  skillId: 'notes',
  at: 1000,
  score: 50,
  passed: false,
  correct: 2,
  total: 4,
  wrong: [1, 3],
  ...extra,
});
beforeEach(() => localStorage.clear());
it('isolates accounts and guest history without replacing other records', () => {
  expect(recordTraining('guest', lesson())).toBe(true);
  recordTraining('account-a', lesson({ at: 2000, score: 100, passed: true, correct: 4, wrong: [] }));
  expect(readTraining('account-b')).toEqual([]);
  expect(mistakeIndices('guest', 'single-note-1')).toEqual([1, 3]);
  expect(bestLessons('account-a')).toEqual({ 'single-note-1': 100 });
});
it('keeps original mistake indices when a focused review clears them, without granting a course completion', () => {
  recordTraining('guest', lesson());
  recordTraining(
    'guest',
    lesson({ at: 2000, review: true, score: 50, passed: true, total: 2, correct: 1, wrong: [3] }),
  );
  expect(mistakeIndices('guest', 'single-note-1')).toEqual([3]);
  expect(bestLessons('guest')).toEqual({});
  recordTraining(
    'guest',
    lesson({ at: 3000, review: true, score: 100, passed: true, total: 1, correct: 1, wrong: [] }),
  );
  expect(mistakeIndices('guest', 'single-note-1')).toEqual([]);
  expect(readTraining('guest')).toHaveLength(3);
});
it('deduplicates the same completion and excludes challenges from course unlocks and mistakes', () => {
  const challenge = lesson({ lessonId: 'challenge-30-1', skillId: 'challenge-30', passed: true });
  recordTraining('guest', challenge);
  recordTraining('guest', challenge);
  expect(readTraining('guest')).toHaveLength(1);
  expect(bestLessons('guest')).toEqual({});
  expect(mistakeIndices('guest', 'challenge-30-1')).toEqual([]);
});
it('rejects invalid metrics and keeps readable history when another item is damaged', () => {
  expect(recordTraining('guest', lesson({ score: NaN }))).toBe(false);
  recordTraining('guest', lesson());
  localStorage.setItem('melody-training-v1:guest:damaged', '{');
  expect(readTraining('guest')).toHaveLength(1);
});
it('refreshes the current page immediately and switches scope without leaking the previous account', () => {
  const hook = renderHook(({ scope }) => useTraining(scope), { initialProps: { scope: 'guest' } });
  act(() => {
    recordTraining('guest', lesson());
  });
  expect(hook.result.current).toHaveLength(1);
  hook.rerender({ scope: 'account-b' });
  expect(hook.result.current).toEqual([]);
  hook.unmount();
});
