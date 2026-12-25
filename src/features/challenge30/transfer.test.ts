import { expect, it } from 'vitest';
import { EMPTY_PROGRESS, TASK_ORDER } from './progress';
import { exportChallenge, mergeChallenge, parseChallengeBackup } from './transfer';
import type { ChallengeProgress } from './types';
it('exports no account identity and validates version and size before accepting a file', () => {
  expect(parseChallengeBackup(exportChallenge(EMPTY_PROGRESS))).toEqual(EMPTY_PROGRESS);
  expect(() => parseChallengeBackup('{bad')).toThrow();
  expect(() => parseChallengeBackup(JSON.stringify({ version: 2 }))).toThrow();
  expect(() => parseChallengeBackup('x'.repeat(500001))).toThrow();
});
it('merges overlapping backups idempotently without counting the same answers twice or losing a completion', () => {
  const first: ChallengeProgress = {
    version: 1,
    startedOn: '2026-12-01',
    days: {
      1: { completedTasks: [...TASK_ORDER], attempts: 8, correct: 7, completedAt: '2026-12-01T10:00:00Z' },
    },
    rewards: [1],
  };
  const other: ChallengeProgress = {
    version: 1,
    startedOn: '2026-12-02',
    days: {
      1: { completedTasks: ['warmup', 'learn'], attempts: 10, correct: 8 },
      2: { completedTasks: ['warmup'], attempts: 0, correct: 0 },
    },
    rewards: [],
  };
  const merged = mergeChallenge(first, other);
  expect(merged.days['1'].attempts).toBe(10);
  expect(merged.days['1'].completedTasks).toEqual(TASK_ORDER);
  expect(merged.rewards).toEqual([1]);
  expect(mergeChallenge(merged, other)).toEqual(merged);
  expect(first.days['1'].attempts).toBe(8);
});
