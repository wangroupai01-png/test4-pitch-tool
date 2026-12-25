import { beforeEach, expect, it, vi } from 'vitest';
import { getCatalog } from '../catalog';
import { bestScores, canStudy, loadGoal, planDay, standardGoal, storeGoal, validGoal } from './plan';
import type { TrainingRecord } from './records';
vi.mock('../../lib/supabase', () => ({ supabase: {} }));
const catalog = getCatalog();
const now = new Date(2026, 11, 25, 12);
const full: TrainingRecord = {
  lessonId: 'single_note_1_l1',
  lessonName: '认识中央C',
  skillId: 'single_note_1',
  at: now.getTime(),
  score: 83,
  passed: true,
  correct: 5,
  total: 6,
  wrong: [0],
};
const fixed: TrainingRecord = {
  ...full,
  wrong: [],
  review: true,
  total: 1,
  correct: 1,
  at: now.getTime() + 2000,
  score: 100,
};
function day(records: TrainingRecord[] = [], goal = standardGoal, date = now) {
  return planDay(catalog, goal, records, bestScores(records), date);
}
beforeEach(() => localStorage.clear());
it.each([5, 10, 15])('plans one session per five estimated minutes for a goal of %i', (minutes) => {
  const plan = day([], { ...standardGoal, minutes });
  expect(plan.tasks).toHaveLength(minutes / 5);
  expect(plan.primary.url).toBe('/lesson/single_note_1_l1?plan=1');
});
it('preserves the assessment and separates account and browser goals', () => {
  const goal = validGoal(15, 'complex_intervals', 5);
  expect(storeGoal('guest', goal, true)).toBe(true);
  const before = loadGoal('guest');
  expect(before.assessedAt).toBeGreaterThan(0);
  storeGoal('guest', { ...before, minutes: 5 });
  expect(loadGoal('guest')).toEqual({ ...before, minutes: 5 });
  expect(loadGoal('another')).toEqual(standardGoal);
  localStorage.setItem('onboarding_data', '{');
  expect(loadGoal('guest')).toEqual(standardGoal);
  expect(validGoal(40, null, 42)).toEqual(standardGoal);
});
it('recommends the missed item then the next lesson without awarding extra completions', () => {
  expect(day([full]).primary.url).toBe('/lesson/single_note_1_l1?mistakes=1');
  const all = [fixed, fixed, full, full];
  const plan = day(all);
  expect(plan.debt).toBe(0);
  expect(plan.count).toBe(2);
  expect(plan.finished).toBe(true);
  expect(plan.completedToday).toEqual(['认识中央C', '错音复练']);
  expect(bestScores(all)).toEqual(new Map([[full.lessonId, 83]]));
  expect(plan.primary.id).toBe('single_note_1_l2');
  const nextDay = day(all, standardGoal, new Date(2026, 11, 26, 0, 0, 1));
  expect(nextDay.count).toBe(0);
  expect(nextDay.primary.id).toBe('single_note_1_l2');
});
it('requires a full pass after a focused correction of a failed lesson', () => {
  const all = [fixed, { ...full, passed: false }];
  expect(bestScores(all).size).toBe(0);
  expect(day(all).primary.type).toBe('retry');
  expect(day(all).primary.id).toBe(full.lessonId);
});
it('lets a new assessment take priority without losing old errors', () => {
  const plan = day([full], { ...standardGoal, skill: 'complex_intervals', assessedAt: full.at + 50 });
  expect(plan.primary.id).toBe('complex_intervals_1');
  expect(plan.debt).toBe(1);
});
it('advances from the recommended level instead of jumping back to beginner lessons', () => {
  const goal = { ...standardGoal, skill: 'interval_basic' };
  const scores = new Map(catalog.lessons.filter((l) => l.skill_id === goal.skill).map((l) => [l.id, 83]));
  const plan = planDay(catalog, goal, [], scores, now);
  expect(plan.primary.id).toBe('speed_l1');
  for (const skill of catalog.skills) {
    const open = canStudy(skill, catalog, scores, goal, []);
    if (skill.id === 'speed_identify' || skill.id === goal.skill) expect(open).toBe(true);
    if (skill.id === 'pitch_advanced') expect(open).toBe(false);
  }
});
it('keeps challenge sessions in daily totals and outside of lesson unlocks', () => {
  const attempt = { ...full, lessonId: 'challenge-30-1', skillId: 'challenge-30', wrong: [] };
  expect(day([attempt]).count).toBe(1);
  expect(bestScores([attempt]).size).toBe(0);
});
