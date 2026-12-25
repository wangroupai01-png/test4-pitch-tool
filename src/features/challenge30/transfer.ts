import { EMPTY_PROGRESS, normalizeProgress, TASK_ORDER } from './progress';
import type { ChallengeProgress } from './types';

export function exportChallenge(progress: ChallengeProgress): string {
  return JSON.stringify(
    {
      format: 'melody-challenge-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      progress: normalizeProgress(progress),
    },
    null,
    2,
  );
}
export function parseChallengeBackup(text: string): ChallengeProgress {
  if (text.length > 500_000) throw new Error('文件过大，请选择小于 500 KB 的挑战备份。');
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('文件不是有效的 JSON 备份。');
  }
  if (
    value?.format !== 'melody-challenge-backup' ||
    value.version !== 1 ||
    value.progress?.version !== 1 ||
    !value.progress.days ||
    typeof value.progress.days !== 'object' ||
    !Array.isArray(value.progress.rewards)
  )
    throw new Error('这不是受支持的 30 天挑战备份。');
  return normalizeProgress(value.progress);
}
export function mergeChallenge(current: ChallengeProgress, incoming: ChallengeProgress): ChallengeProgress {
  const result = normalizeProgress(current);
  const other = normalizeProgress(incoming);
  for (let day = 1; day <= 30; day += 1) {
    const key = String(day);
    const left = result.days[key];
    const right = other.days[key];
    if (!right) continue;
    if (!left) {
      result.days[key] = right;
      continue;
    }
    const leftTime = Date.parse(left.completedAt || left.startedAt || '') || 0;
    const rightTime = Date.parse(right.completedAt || right.startedAt || '') || 0;
    // Keep one complete statistical snapshot; adding overlapping backups would double-count answers.
    const statistics =
      right.attempts > left.attempts || (right.attempts === left.attempts && rightTime > leftTime)
        ? right
        : left;
    result.days[key] = {
      ...statistics,
      completedTasks: TASK_ORDER.filter(
        (task) => left.completedTasks.includes(task) || right.completedTasks.includes(task),
      ),
      startedAt: [left.startedAt, right.startedAt].filter((value): value is string => !!value).sort()[0],
      completedAt: left.completedAt || right.completedAt,
    };
  }
  result.rewards = [...new Set([...result.rewards, ...other.rewards])];
  result.startedOn = [result.startedOn, other.startedOn]
    .filter((value): value is string => !!value)
    .sort()[0];
  return normalizeProgress(result || EMPTY_PROGRESS);
}
