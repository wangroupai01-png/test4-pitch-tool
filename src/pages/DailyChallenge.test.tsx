import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const { settleDailyChallenge, user, playNote, stopCurrentNote, guest } = vi.hoisted(() => ({
  settleDailyChallenge: vi.fn(),
  user: { id: 'qa-player' },
  playNote: vi.fn(),
  stopCurrentNote: vi.fn(),
  guest: { value: false },
}));
vi.mock('../features/lessons/LessonSingingExercise', () => ({
  LessonSingingExercise: ({ onComplete }: { onComplete: (passed: boolean) => void }) => (
    <button onClick={() => onComplete(true)}>通过跟唱</button>
  ),
}));
vi.mock('../store/useUserStore', () => ({ useUserStore: () => ({ user: guest.value ? null : user }) }));
vi.mock('../hooks/useAudioPlayer', () => ({
  useAudioPlayer: () => ({ playNote, stopCurrentNote, isReady: true }),
}));
vi.mock('../services/settlementService', () => ({ settleDailyChallenge }));
vi.mock('../utils/achievementChecker', () => ({
  updateStreak: vi.fn().mockResolvedValue(null),
  checkAndUnlockAchievements: vi.fn().mockResolvedValue(null),
}));
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => {
      const query: any = {};
      for (const method of ['select', 'eq']) query[method] = () => query;
      query.maybeSingle = () => Promise.resolve({ data: null, error: null });
      return query;
    },
  },
}));
vi.mock('framer-motion', async () => {
  const { createElement, Fragment } = await import('react');
  return {
    AnimatePresence: Fragment,
    motion: new Proxy(
      {},
      {
        get: (_target, tag: string) => (props: any) => {
          const clean = { ...props };
          for (const key of ['initial', 'animate', 'exit', 'whileHover', 'whileTap', 'transition'])
            delete clean[key];
          return createElement(tag, clean);
        },
      },
    ),
  };
});
import { DailyChallenge } from './DailyChallenge';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 25, 12));
  settleDailyChallenge.mockReset();
  playNote.mockReset();
  playNote.mockResolvedValue(true);
  stopCurrentNote.mockClear();
  guest.value = false;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const open = () =>
  render(
    <MemoryRouter>
      <DailyChallenge />
    </MemoryRouter>,
  );
const expire = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(31_000);
  });

describe('daily challenge settlement and deadline', () => {
  it('ends the Friday challenge at 30 seconds and submits once', async () => {
    settleDailyChallenge.mockResolvedValue({ bestScore: 0, firstCompletion: true, xpAwarded: 50 });
    open();
    await expire();
    expect(screen.getByText('挑战完成！')).toBeInTheDocument();
    expect(settleDailyChallenge).toHaveBeenCalledWith(0, 'speed');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(settleDailyChallenge).toHaveBeenCalledTimes(1);
    expect(screen.getByText('+50 XP')).toBeInTheDocument();
  });

  it('shows a failed save, allows retry, and only displays confirmed rewards', async () => {
    settleDailyChallenge.mockRejectedValueOnce(new Error('offline'));
    open();
    await expire();
    expect(screen.getByRole('alert')).toHaveTextContent('保存失败');
    expect(screen.queryByText('+50 XP')).not.toBeInTheDocument();
    settleDailyChallenge.mockResolvedValueOnce({ bestScore: 80, firstCompletion: false, xpAwarded: 0 });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '重试保存' }));
    });
    expect(screen.getByText('今日最高分: 80')).toBeInTheDocument();
    expect(screen.queryByText('+50 XP')).not.toBeInTheDocument();
  });

  it('recovers a stalled save without letting a late confirmation overwrite the retry', async () => {
    type Result = { bestScore: number; firstCompletion: boolean; xpAwarded: number };
    let confirm!: (result: Result) => void;
    const pending = new Promise<Result>((resolve) => {
      confirm = resolve;
    });
    settleDailyChallenge.mockReturnValueOnce(pending);
    open();
    await expire();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('保存失败');
    settleDailyChallenge.mockResolvedValueOnce({ bestScore: 90, firstCompletion: false, xpAwarded: 0 });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '重试保存' }));
    });
    await act(async () => confirm({ bestScore: 10, firstCompletion: true, xpAwarded: 50 }));
    expect(screen.getByText('今日最高分: 90')).toBeInTheDocument();
    expect(screen.queryByText('+50 XP')).not.toBeInTheDocument();
  });

  it('starts the new weekday when a replay crosses midnight', async () => {
    settleDailyChallenge.mockResolvedValueOnce({ bestScore: 0, firstCompletion: true, xpAwarded: 50 });
    open();
    await expire();
    vi.setSystemTime(new Date(2026, 11, 26, 0, 1));
    fireEvent.click(screen.getByRole('button', { name: '再挑战一次' }));
    await expire();
    expect(screen.queryByText('挑战完成！')).not.toBeInTheDocument();
    expect(settleDailyChallenge).toHaveBeenCalledTimes(1);
  });

  it('does not claim another XP reward when replaying the same day', async () => {
    settleDailyChallenge.mockResolvedValueOnce({ bestScore: 0, firstCompletion: true, xpAwarded: 50 });
    open();
    await expire();
    settleDailyChallenge.mockResolvedValueOnce({ bestScore: 0, firstCompletion: false, xpAwarded: 0 });
    fireEvent.click(screen.getByRole('button', { name: '再挑战一次' }));
    await expire();
    expect(settleDailyChallenge).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('+50 XP')).not.toBeInTheDocument();
  });
});

describe('daily challenge exercise integration', () => {
  it('completes all five Tuesday singing targets through the singing exercise callback', async () => {
    vi.setSystemTime(new Date(2026, 11, 22, 12));
    settleDailyChallenge.mockResolvedValue({ bestScore: 100, firstCompletion: true, xpAwarded: 50 });
    open();
    for (let index = 0; index < 5; index++) {
      fireEvent.click(screen.getByRole('button', { name: '通过跟唱' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1300);
      });
    }
    expect(screen.getByText('挑战完成！')).toBeInTheDocument();
    expect(settleDailyChallenge).toHaveBeenCalledWith(100, 'sing');
  });
  it('renders interval choices on Wednesday and singing after the first Thursday listening question', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 12));
    const view = open();
    expect(screen.getByText('这两个音相隔什么音程？')).toBeInTheDocument();
    expect(screen.getByText('先依次播放两个音，再作答')).toBeInTheDocument();
    view.unmount();
    vi.setSystemTime(new Date(2026, 11, 24, 12));
    open();
    const choice = screen
      .getAllByRole('button')
      .find((button) => /^[A-G]#?\d$/.test(button.textContent || ''));
    expect(choice).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
    });
    fireEvent.click(choice!);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(screen.getByRole('button', { name: '通过跟唱' })).toBeInTheDocument();
  });
});

describe('guest challenge and awaited interval audio', () => {
  it('lets a guest finish the timed challenge without a cloud reward or settlement call', async () => {
    guest.value = true;
    open();
    await expire();
    expect(screen.getByText('挑战完成！')).toBeInTheDocument();
    expect(settleDailyChallenge).not.toHaveBeenCalled();
    expect(screen.queryByText('+50 XP')).not.toBeInTheDocument();
    expect(screen.getByText(/本次为游客体验/)).toBeInTheDocument();
  });
  it('waits for interval audio startup before scheduling the second note', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 12));
    let start: (value: boolean) => void = () => {};
    playNote
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            start = resolve;
          }),
      )
      .mockResolvedValue(true);
    open();
    fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(playNote).toHaveBeenCalledTimes(1);
    await act(async () => {
      start(true);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(650);
    });
    expect(playNote).toHaveBeenCalledTimes(2);
  });
  it('does not play a second interval note after the first start is cancelled', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 12));
    playNote.mockResolvedValue(false);
    open();
    fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(playNote).toHaveBeenCalledTimes(1);
  });
});

describe('daily listening eligibility', () => {
  const noteChoices = () =>
    screen.getAllByRole('button').filter((button) => /^[A-G]#?\d$/.test(button.textContent || ''));
  it('keeps single-note choices locked until successful playback and locks the next question again', async () => {
    vi.setSystemTime(new Date(2026, 11, 21, 12));
    open();
    expect(noteChoices().every((button) => button.hasAttribute('disabled'))).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
    });
    expect(noteChoices().every((button) => !button.hasAttribute('disabled'))).toBe(true);
    fireEvent.click(noteChoices()[0]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(noteChoices().every((button) => button.hasAttribute('disabled'))).toBe(true);
  });
  it('requires both interval starts, including after a failed second voice and a retry', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 12));
    playNote.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const view = open();
    const choices = () => Array.from(view.container.querySelectorAll('main .grid button'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
      await vi.advanceTimersByTimeAsync(650);
    });
    expect(choices().every((button) => button.hasAttribute('disabled'))).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
      await vi.advanceTimersByTimeAsync(650);
    });
    expect(choices().every((button) => !button.hasAttribute('disabled'))).toBe(true);
  });
  it('ignores the earlier pending interval request when a replay starts', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 12));
    let release: (value: boolean) => void = () => {};
    playNote.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          release = resolve;
        }),
    );
    open();
    fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
      await vi.advanceTimersByTimeAsync(650);
    });
    await act(async () => {
      release(true);
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(playNote).toHaveBeenCalledTimes(3);
  });
});
