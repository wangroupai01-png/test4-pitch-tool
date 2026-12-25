import { useCallback, useEffect, useState } from 'react';
import { completeTask, EMPTY_PROGRESS, normalizeProgress, recordAnswer } from './progress';
import type { ChallengeProgress, ChallengeTaskId } from './types';

const STORAGE_KEY = 'melody-challenge-30-v1';
const LOCK_KEY = `${STORAGE_KEY}-write`;

const readProgress = (): ChallengeProgress => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? normalizeProgress(JSON.parse(stored)) : structuredClone(EMPTY_PROGRESS);
  } catch {
    return structuredClone(EMPTY_PROGRESS);
  }
};

export const useChallengeProgress = () => {
  const [progress, setProgress] = useState<ChallengeProgress>(readProgress);

  const updateProgress = useCallback((update: (current: ChallengeProgress) => ChallengeProgress) => {
    const commit = () => {
      // Read inside the lock so a stale tab never replaces another tab's progress.
      const next = update(readProgress());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setProgress(next);
    };
    if (navigator.locks) {
      void navigator.locks.request(LOCK_KEY, commit).catch(() => setProgress(readProgress()));
    } else {
      commit();
    }
  }, []);

  useEffect(() => {
    const synchronize = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) setProgress(readProgress());
    };
    window.addEventListener('storage', synchronize);
    updateProgress((current) => current);
    return () => window.removeEventListener('storage', synchronize);
  }, [updateProgress]);

  const finishTask = useCallback((day: number, task: ChallengeTaskId) => {
    updateProgress((current) => completeTask(current, day, task, new Date().toISOString()));
  }, [updateProgress]);

  const saveAnswer = useCallback((day: number, correct: boolean) => {
    updateProgress((current) => recordAnswer(current, day, correct));
  }, [updateProgress]);

  return { progress, finishTask, saveAnswer };
};
