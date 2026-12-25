import { useCallback, useEffect, useState } from 'react';
import { completeTask, EMPTY_PROGRESS, normalizeProgress, recordAnswer } from './progress';
import type { ChallengeProgress, ChallengeTaskId } from './types';
import { useUserStore } from '../../store/useUserStore';

const LEGACY_KEY = 'melody-challenge-30-v1';
export const challengeStorageKey = (scope: string) => `melody-challenge-30-v2:${encodeURIComponent(scope)}`;
const CHANGE = 'melody:challenge-progress';

export const readChallengeProgress = (scope: string): ChallengeProgress => {
  try {
    // Legacy, unscoped progress stays with the device's guest profile.
    const stored =
      localStorage.getItem(challengeStorageKey(scope)) ??
      (scope === 'guest' ? localStorage.getItem(LEGACY_KEY) : null);
    return stored ? normalizeProgress(JSON.parse(stored)) : structuredClone(EMPTY_PROGRESS);
  } catch {
    return structuredClone(EMPTY_PROGRESS);
  }
};

export const useChallengeProgress = () => {
  const scope = useUserStore((state) => state.user?.id ?? 'guest');
  const [snapshot, setSnapshot] = useState(() => ({ scope, progress: readChallengeProgress(scope) }));
  const [storageError, setStorageError] = useState<string | null>(null);
  const progress = snapshot.scope === scope ? snapshot.progress : readChallengeProgress(scope);
  const updateProgress = useCallback(
    (update: (current: ChallengeProgress) => ChallengeProgress): Promise<boolean> => {
      const commit = () => {
        try {
          const next = update(readChallengeProgress(scope));
          localStorage.setItem(challengeStorageKey(scope), JSON.stringify(next));
          setSnapshot({ scope, progress: next });
          setStorageError(null);
          window.dispatchEvent(new Event(CHANGE));
          return true;
        } catch {
          setStorageError('本机存储空间不足或不可用，本次变更未保存。请先导出已有记录。');
          return false;
        }
      };
      return navigator.locks
        ? navigator.locks.request(`${challengeStorageKey(scope)}-write`, commit).catch(() => false)
        : Promise.resolve(commit());
    },
    [scope],
  );
  useEffect(() => {
    const refresh = () => setSnapshot({ scope, progress: readChallengeProgress(scope) });
    const storage = (event: StorageEvent) => {
      if (event.key === null || event.key === challengeStorageKey(scope)) refresh();
    };
    refresh();
    void updateProgress((current) => current);
    window.addEventListener('storage', storage);
    window.addEventListener(CHANGE, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('storage', storage);
      window.removeEventListener(CHANGE, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [scope, updateProgress]);
  const finishTask = useCallback(
    (day: number, task: ChallengeTaskId) =>
      updateProgress((current) => completeTask(current, day, task, new Date().toISOString())),
    [updateProgress],
  );
  const saveAnswer = useCallback(
    (day: number, correct: boolean) => updateProgress((current) => recordAnswer(current, day, correct)),
    [updateProgress],
  );
  return { scope, progress, finishTask, saveAnswer, updateProgress, storageError };
};
