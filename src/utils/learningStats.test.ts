import { describe, expect, it } from 'vitest';
import { calculateStats } from './learningStats';
import { calendarDaysBetween, localDateKey, parseLocalDate } from './localDate';
import { guestOnboardingFields, onboardingFields, recommendation } from './onboarding';

describe('learning data and local dates', () => {
  const now = new Date(2026, 11, 25, 11);
  it('does not make up scores or attempts for new accounts', () => {
    const result = calculateStats([], [], [], [], now);
    expect(result).toMatchObject({ notes: [], trend: [], overall: null });
    expect(Object.values(result.abilities).every(x => x === null)).toBe(true);
    expect(result.weekly).toHaveLength(7);
    expect(result.weekly.every(d => d.xp === 0)).toBe(true);
  });
  it('counts only observed note responses, completed courses, and recorded rewards', () => {
    const result = calculateStats([
      { lesson_id: 'a', completed_at: '2026-12-25T00:01:00', best_score: 90 },
      { lesson_id: 'b', completed_at: '2026-12-25T14:01:00', best_score: 70 },
      { lesson_id: 'c', completed_at: null, best_score: 0 },
    ], [{ id: 'a', skill_id: 'single_note_1' }, { id: 'b', skill_id: 'single_note_2' }], [
      { question_type: 'note', target_value: '60', attempts: 3, correct: 2 },
      { question_type: 'interval', target_value: '60', attempts: 5, correct: 1 },
      { question_type: 'note', target_value: '55', attempts: 0, correct: 0 },
    ], [{ created_at: '2026-12-25T00:00:00', xp_amount: 20 }], now);
    expect(result.overall).toBe(80);
    expect(result.abilities.pitch).toBe(80);
    expect(result.abilities.interval).toBeNull();
    expect(result.notes).toEqual([{ midi: 60, noteName: 'C4', correctRate: 67, totalCount: 3 }]);
    expect(result.weekly.at(-1)).toEqual({ date: '2026-12-25', xp: 20 });
    expect(result.trend).toEqual([{ date: '2026-12-25', score: 80 }]);
  });
  it('round trips a SQL calendar day at midnight, including DST and year boundaries', () => {
    for (const key of ['2026-12-25', '2026-03-08', '2026-11-01', '2027-01-01']) {
      const date = parseLocalDate(key);
      expect(date.getHours()).toBe(0);
      expect(localDateKey(date)).toBe(key);
      const next = new Date(date);
      next.setDate(date.getDate() + 1);
      expect(calendarDaysBetween(date, next)).toBe(1);
    }
  });
});

describe('onboarding transfer', () => {
  it('uses the existing course IDs and stores the selected goal', () => {
    expect(recommendation(4).skill).toBe('speed_identify');
    expect(recommendation(5).name).toBe('复杂音程');
    const storage = { getItem: () => JSON.stringify({ score: 5, dailyGoal: 15 }) };
    expect(guestOnboardingFields(storage)).toEqual({
      onboarding_step: 4, ability_level: 'advanced', ability_test_score: 5,
      daily_goal_minutes: 15, recommended_skill: 'complex_intervals',
    });
  });
  it('handles older or invalid guest settings without publishing invalid values', () => {
    expect(onboardingFields(-4, 600)).toMatchObject({ ability_test_score: 0, daily_goal_minutes: 10 });
    const data = new Map([['onboarding_data', '{'], ['onboarding_ability_score', '4']]);
    expect(guestOnboardingFields({ getItem: key => data.get(key) ?? null }))
      .toMatchObject({ ability_test_score: 4, ability_level: 'intermediate', recommended_skill: 'speed_identify' });
    expect(guestOnboardingFields({ getItem: () => null })).toEqual({ onboarding_step: 0 });
  });
});
