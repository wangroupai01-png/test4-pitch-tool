import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useCurriculum } from './useCurriculum';
import { recordTraining } from './records';
import { loadGoal } from './plan';

const db = vi.hoisted(() => ({ account: 'a', failed: false, upsert: vi.fn() }));
vi.mock('../../store/useUserStore', () => ({
  useUserStore: (selector: (s: unknown) => unknown) =>
    selector({ user: db.account ? { id: db.account } : null }),
}));
vi.mock('../catalog', () => ({
  useCatalog: () => ({ skills: [], lessons: [] }),
  refreshCatalog: () => Promise.resolve(),
}));
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: (name: string) => {
      const rows: Record<string, unknown> = {
        user_lesson_progress: [{ lesson_id: 'cloud', best_score: 90, status: 'completed' }],
        user_skill_progress: [{ skill_id: 'next', status: 'unlocked' }],
        user_onboarding: {
          daily_goal_minutes: 15,
          recommended_skill: 'speed_identify',
          ability_test_score: 4,
        },
      };
      const read = () =>
        db.failed ? { error: new Error('offline') } : { data: rows[name], count: 2, error: null };
      const query = {
        select: () => query,
        eq: () => query,
        lte: () => query,
        abortSignal: () => ({ ...read(), maybeSingle: read }),
        upsert: db.upsert,
      };
      return query;
    },
  },
}));
beforeEach(() => {
  localStorage.clear();
  db.failed = false;
  db.account = 'a';
  db.upsert.mockReset();
  recordTraining('a', {
    skillId: 'notes',
    lessonId: 'local',
    lessonName: '第一课',
    at: Date.now(),
    score: 80,
    passed: true,
    correct: 4,
    total: 5,
    wrong: [3],
  });
});
it('retains confirmed and device progress during a failed refresh, scoped to the account', async () => {
  const { result, rerender } = renderHook(() => useCurriculum());
  await waitFor(() => expect(result.current.due).toBe(2));
  expect(result.current.scores.get('cloud')).toBe(90);
  expect(result.current.scores.get('local')).toBe(80);
  expect([...result.current.localOnly]).toEqual(['local']);
  expect(result.current.goal.minutes).toBe(15);
  db.failed = true;
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.syncError).toBe(true));
  expect(result.current.scores.size).toBe(2);
  expect(result.current.unlocked).toContain('next');
  db.account = 'b';
  rerender();
  expect(result.current.scores.size).toBe(0);
  expect(result.current.goal.minutes).toBe(10);
  await waitFor(() => expect(result.current.syncError).toBe(true));
});
it('applies goal changes only after a successful account update', async () => {
  const { result } = renderHook(() => useCurriculum());
  await waitFor(() => expect(result.current.goal.minutes).toBe(15));
  const next = { ...result.current.goal, minutes: 5 };
  db.upsert.mockResolvedValueOnce({ error: new Error('offline') }).mockResolvedValueOnce({ error: null });
  await expect(result.current.updateGoal(next)).rejects.toThrow('offline');
  expect(loadGoal('a').minutes).toBe(15);
  await act(async () => result.current.updateGoal(next));
  expect(loadGoal('a').minutes).toBe(5);
  expect(result.current.goal.minutes).toBe(5);
  expect(db.upsert).toHaveBeenCalledWith(
    expect.objectContaining({ user_id: 'a', daily_goal_minutes: 5, recommended_skill: 'speed_identify' }),
    { onConflict: 'user_id' },
  );
});
