import type { Catalog, Skill } from '../catalog';
import type { TrainingRecord } from './records';
import { localDateKey } from '../../utils/localDate';

export interface Goal {
  minutes: number;
  skill: string;
  score?: number;
  assessedAt?: number;
}
export interface Task {
  id: string;
  title: string;
  type: 'review' | 'lesson' | 'retry' | 'done' | 'extra';
  url: string;
}

export const standardGoal: Goal = { minutes: 10, skill: 'single_note_1' };
export function validGoal(minutes: unknown, skill: unknown, score?: unknown): Goal {
  return {
    minutes: [5, 10, 15].includes(Number(minutes)) ? Number(minutes) : 10,
    skill: typeof skill === 'string' && skill ? skill : standardGoal.skill,
    ...(typeof score === 'number' && Number.isInteger(score) && score >= 0 && score <= 5 ? { score } : {}),
  };
}
export function loadGoal(scope: string): Goal {
  try {
    const raw = localStorage.getItem(scope === 'guest' ? 'onboarding_data' : 'mc:plan:' + scope);
    if (raw) {
      const data = JSON.parse(raw);
      return {
        ...validGoal(data.dailyGoal, data.recommendedSkill, data.score),
        assessedAt: Number(data.assessedAt) || 0,
      };
    }
  } catch {
    /* Storage may be unavailable. */
  }
  return standardGoal;
}
export function storeGoal(scope: string, goal: Goal, assessed = false): boolean {
  try {
    localStorage.setItem(
      scope === 'guest' ? 'onboarding_data' : 'mc:plan:' + scope,
      JSON.stringify({
        dailyGoal: goal.minutes,
        recommendedSkill: goal.skill,
        score: goal.score,
        assessedAt: assessed ? Date.now() : (goal.assessedAt ?? loadGoal(scope).assessedAt),
      }),
    );
    if (scope === 'guest') {
      localStorage.setItem('onboarding_completed', 'true');
      if (goal.score != null) localStorage.setItem('onboarding_ability_score', String(goal.score));
    }
    return true;
  } catch {
    return false;
  }
}

export function bestScores(records: TrainingRecord[]) {
  const done = new Map<string, number>();
  for (const item of records) {
    if (item.passed && !item.review && item.skillId !== 'challenge-30')
      done.set(item.lessonId, Math.max(done.get(item.lessonId) || 0, item.score));
  }
  return done;
}

export function canStudy(
  skill: Skill,
  catalog: Catalog,
  scores: Map<string, number>,
  goal: Goal,
  unlocked: string[],
) {
  if (!skill.prerequisite_skill_id || skill.id === goal.skill || unlocked.includes(skill.id)) return true;
  const previous = catalog.lessons.filter((lesson) => lesson.skill_id === skill.prerequisite_skill_id);
  return (
    catalog.lessons.some((lesson) => lesson.skill_id === skill.id && scores.has(lesson.id)) ||
    (previous.length > 0 && previous.every((lesson) => scores.has(lesson.id)))
  );
}

export function planDay(
  catalog: Catalog,
  goal: Goal,
  records: TrainingRecord[],
  scores: Map<string, number>,
  date: Date,
  unlocked: string[] = [],
) {
  const { skills, lessons } = catalog;
  const groups = skills.map((skill) => ({
    ...skill,
    lessons: lessons.filter((l) => l.skill_id === skill.id),
  }));
  const known = new Set(lessons.map((l) => l.id));
  const today = localDateKey(date);
  const latest = new Map<string, TrainingRecord>();
  const passed = new Map<string, string>();
  // useTraining returns newest first. A focused correction is one activity, never a second lesson.
  for (const row of records) {
    if (!latest.has(row.lessonId)) latest.set(row.lessonId, row);
    if (row.passed && localDateKey(new Date(row.at)) === today) {
      const id = (row.review ? 'review:' : 'lesson:') + row.lessonId;
      if (!passed.has(id)) passed.set(id, row.review ? '错音复练' : row.lessonName);
    }
  }
  const mistakes = [...latest.values()].filter((r) => r.wrong.length && known.has(r.lessonId));
  const debt = mistakes.reduce((sum, r) => sum + r.wrong.length, 0);
  const target = goal.minutes / 5;
  const finished = passed.size >= target;
  const recent = records.find((r) => !r.review && known.has(r.lessonId));
  const placed = !!goal.assessedAt && (!recent || recent.at < goal.assessedAt);
  const focus =
    !placed &&
    recent &&
    groups.find((s) => s.id === recent.skillId && canStudy(s, catalog, scores, goal, unlocked));
  const start = focus || groups.find((s) => s.id === goal.skill);
  const pivot = start ? groups.indexOf(start) : 0;
  const path = [...groups.slice(pivot), ...groups.slice(0, pivot)];
  const pending: Task[] = placed
    ? []
    : mistakes.map((m) => ({
        id: m.lessonId,
        title: m.lessonName,
        type: 'review',
        url: '/lesson/' + m.lessonId + '?mistakes=1',
      }));
  // Simulate the plan in order so a later step can depend on an earlier one.
  const expected = new Map(scores);
  for (const skill of path) {
    if (!canStudy(skill, catalog, expected, goal, unlocked)) continue;
    for (const item of skill.lessons) {
      if (expected.has(item.id)) continue;
      const retry = latest.has(item.id);
      pending.push({
        id: item.id,
        title: item.name,
        type: retry ? 'retry' : 'lesson',
        url: '/lesson/' + item.id + '?plan=1',
      });
      expected.set(item.id, 100);
    }
  }
  const tasks = pending.slice(0, Math.max(1, target - passed.size));
  const primary: Task = tasks[0] || { id: 'practice', title: '自由练习', type: 'extra', url: '/practice' };
  const completedToday = Array.from(passed.values()).reverse();
  return {
    groups,
    primary,
    tasks,
    finished,
    placed,
    count: passed.size,
    target,
    mistakes,
    debt,
    completedToday,
  };
}
