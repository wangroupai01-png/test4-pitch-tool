import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { challengeStorageKey, useChallengeProgress } from './useChallengeProgress';

const KEY = challengeStorageKey('guest');
const stored = () => JSON.parse(localStorage.getItem(KEY)!);

beforeEach(() => {
  localStorage.clear();
  // Model the browser's exclusive lock with one queue shared by all hook instances.
  let queue = Promise.resolve();
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_name: string, callback: () => void) => {
        queue = queue.then(callback);
        return queue;
      },
    },
  });
});

describe('challenge progress persistence', () => {
  it('reads the latest saved progress before writing from a stale instance', async () => {
    const first = renderHook(useChallengeProgress);
    const second = renderHook(useChallengeProgress);
    await waitFor(() => expect(localStorage.getItem(KEY)).not.toBeNull());
    await act(async () => {
      second.result.current.finishTask(1, 'warmup');
      second.result.current.finishTask(1, 'learn');
      second.result.current.saveAnswer(1, true);
    });
    await act(async () => first.result.current.finishTask(1, 'learn'));
    expect(stored().days['1']).toMatchObject({
      completedTasks: ['warmup', 'learn'],
      attempts: 1,
      correct: 1,
    });
    first.unmount();
    second.unmount();
  });

  it('serializes concurrent answer increments rather than replacing them', async () => {
    const first = renderHook(useChallengeProgress);
    const second = renderHook(useChallengeProgress);
    await act(async () => {
      first.result.current.saveAnswer(1, true);
      second.result.current.saveAnswer(1, false);
    });
    expect(stored().days['1']).toMatchObject({ attempts: 2, correct: 1 });
    first.unmount();
    second.unmount();
  });

  it('repairs damaged values and synchronizes updates from another tab', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ version: 1, startedOn: 'invalid', days: { 1: {} }, rewards: [] }),
    );
    const hook = renderHook(useChallengeProgress);
    await waitFor(() => expect(stored().days['1'].completedTasks).toEqual([]));
    const next = {
      version: 1,
      days: { 1: { completedTasks: ['warmup'], attempts: 2, correct: 1 } },
      rewards: [],
    };
    act(() => {
      localStorage.setItem(KEY, JSON.stringify(next));
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    });
    expect(hook.result.current.progress.days['1']).toMatchObject(next.days['1']);
    hook.unmount();
  });
});

it('keeps legacy guest progress and account progress separate when switching identities', async () => {
  const { useUserStore } = await import('../../store/useUserStore');
  const original = {
    version: 1,
    days: { 1: { completedTasks: ['warmup'], attempts: 2, correct: 1 } },
    rewards: [],
  };
  localStorage.setItem('melody-challenge-30-v1', JSON.stringify(original));
  const hook = renderHook(useChallengeProgress);
  await waitFor(() => expect(hook.result.current.progress.days['1'].attempts).toBe(2));
  act(() =>
    useUserStore.setState({
      user: { id: 'account-a' } as NonNullable<ReturnType<typeof useUserStore.getState>['user']>,
    }),
  );
  expect(hook.result.current.scope).toBe('account-a');
  expect(hook.result.current.progress.days).toEqual({});
  await act(async () => {
    await hook.result.current.finishTask(1, 'warmup');
  });
  act(() => useUserStore.setState({ user: null }));
  expect(hook.result.current.progress.days['1'].attempts).toBe(2);
  expect(JSON.parse(localStorage.getItem(challengeStorageKey('account-a'))!).days['1'].attempts).toBe(0);
  expect(JSON.parse(localStorage.getItem('melody-challenge-30-v1')!)).toEqual(original);
  hook.unmount();
});
