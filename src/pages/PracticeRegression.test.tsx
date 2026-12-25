import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuizMode } from './QuizMode';
import { SingMode } from './SingMode';

const fixtures = vi.hoisted(() => ({
  pitch: null as any,
  note: 69,
  userState: {} as any,
  start: vi.fn(async () => true),
  stop: vi.fn(),
  play: vi.fn(async () => {}),
  update: vi.fn(),
  settle: vi.fn(async () => ({ bestScore: 0, bestLevel: 1, totalGames: 1 })),
}));
vi.mock('../hooks/usePitchDetector', () => ({ usePitchDetector: () => ({
  startListening: fixtures.start, stopListening: fixtures.stop,
  isListening: true, isStarting: false, pitch: fixtures.pitch, error: null,
}) }));
vi.mock('../hooks/useAudioPlayer', () => ({ useAudioPlayer: () => ({ playNote: fixtures.play }) }));
vi.mock('../store/useUserStore', () => ({ useUserStore: Object.assign(() => fixtures.userState, {
  setState: (callback: any) => Object.assign(fixtures.userState, callback(fixtures.userState)),
}) }));
vi.mock('../lib/supabase', () => ({ supabase: { from: () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null, error: null }) };
  return query;
} } }));
vi.mock('../services/settlementService', () => ({ settleGameScore: fixtures.settle }));
vi.mock('../utils/musicTheory', async (original) => ({ ...await original<any>(), getRandomNote: () => fixtures.note }));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('../components/game/PitchVisualizer', () => ({ PitchVisualizer: () => null }));
vi.mock('../components/ui/ShareButton', () => ({ ShareButton: () => null }));
vi.mock('framer-motion', async () => {
  const React = await import('react');
  const component = (tag: string) => React.forwardRef((props: any, ref: any) => {
    const clean = { ...props, ref };
    for (const key of ['initial', 'animate', 'exit', 'whileHover', 'whileTap', 'transition']) delete clean[key];
    return React.createElement(tag, clean);
  });
  return { motion: { div: component('div'), button: component('button') }, AnimatePresence: ({ children }: any) => children };
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-25T05:00:00Z'));
  vi.clearAllMocks();
  fixtures.pitch = null;
  fixtures.note = 69;
  fixtures.userState = { isGuest: true, user: null, updateGuestScore: fixtures.update, guestData: {
    quizHighScore: 0, quizBestStreak: 0, singHighScore: 0, singBestLevel: 0, totalGames: 0,
  } };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const startSing = async () => {
  const view = render(<MemoryRouter><SingMode /></MemoryRouter>);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '开始挑战' })); });
  return view;
};

describe('singing game regressions', () => {
  it('uses all three lives and settles exactly once after three silent rounds', async () => {
    await startSing();
    await tick(15000);
    expect(screen.getByText('剩余 2 条命')).toBeInTheDocument();
    await tick(1500);
    await tick(15000);
    expect(screen.getByText('剩余 1 条命')).toBeInTheDocument();
    await tick(1500);
    await tick(15000);
    expect(screen.getByRole('heading', { name: '💀 游戏结束' })).toBeInTheDocument();
    expect(fixtures.update).toHaveBeenCalledExactlyOnceWith('sing', 0, 0);
  });

  it('settles an authenticated zero-score game with an RPC level of at least one', async () => {
    fixtures.userState.isGuest = false;
    fixtures.userState.user = { id: 'local-test-user' };
    await startSing();
    await tick(15000);
    await tick(1500);
    await tick(15000);
    await tick(1500);
    await tick(15000);
    expect(fixtures.settle).toHaveBeenCalledExactlyOnceWith('sing', 0, 1, true);
    expect(screen.getByRole('heading', { name: '💀 游戏结束' })).toBeInTheDocument();
  });

  it('requires the hold duration and gives no progress for the first matching frame', async () => {
    const view = await startSing();
    const frame = async () => {
      fixtures.pitch = { midi: 69, cents: 0, clarity: 1, frequency: 440, note: 'A', octave: 4 };
      await act(async () => { view.rerender(<MemoryRouter><SingMode /></MemoryRouter>); });
    };
    await frame();
    expect(screen.getByText('0%')).toBeInTheDocument();
    for (let i = 0; i < 44; i += 1) { await tick(32); await frame(); }
    expect(screen.queryByText('完美通过!')).not.toBeInTheDocument();
    for (let i = 0; i < 4; i += 1) { await tick(32); await frame(); }
    expect(screen.getByText('完美通过!')).toBeInTheDocument();
  });

  it('blocks overlapping resets and removes all timers on exit', async () => {
    const view = await startSing();
    const retry = screen.getByRole('button', { name: /重置/ });
    fireEvent.click(retry);
    fireEvent.click(retry);
    fireEvent.click(retry);
    await tick(800);
    expect(screen.getByRole('button', { name: /重置.*×2/s })).toBeInTheDocument();
    await tick(6000);
    expect(screen.queryByText('时间到!')).not.toBeInTheDocument();
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('pitch quiz regressions', () => {
  it('finishes and counts a game when the final question times out', async () => {
    fixtures.note = 60;
    render(<MemoryRouter><QuizMode /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '游戏设置' }));
    fireEvent.click(screen.getByRole('button', { name: '3秒' }));
    fireEvent.click(screen.getByRole('button', { name: '开始游戏' }));
    for (let i = 0; i < 9; i += 1) {
      await tick(500);
      fireEvent.click(screen.getByRole('button', { name: 'C4' }));
      fireEvent.click(screen.getByRole('button', { name: /下一题/ }));
    }
    await tick(500);
    await tick(3000);
    expect(screen.getByText('时间到，正确是 C4')).toBeInTheDocument();
    expect(screen.queryByText(/C-1/)).not.toBeInTheDocument();
    await tick(1500);
    expect(screen.getByRole('heading', { name: '🎉 游戏结束' })).toBeInTheDocument();
    expect(fixtures.update).toHaveBeenCalledOnce();
  });

  it('counts an authenticated zero-score completed quiz', async () => {
    fixtures.note = 60;
    fixtures.userState.isGuest = false;
    fixtures.userState.user = { id: 'local-test-user' };
    render(<MemoryRouter><QuizMode /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '快速开始' }));
    for (let i = 0; i < 10; i += 1) {
      await tick(500);
      fireEvent.click(screen.getByRole('button', { name: 'C3' }));
      if (i < 9) fireEvent.click(screen.getByRole('button', { name: /下一题/ }));
    }
    await tick(1500);
    expect(fixtures.settle).toHaveBeenCalledExactlyOnceWith('quiz', 0, 1, true);
  });

  it('persists unlimited-mode high scores and allows a clean end', async () => {
    fixtures.note = 60;
    render(<MemoryRouter><QuizMode /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '游戏设置' }));
    fireEvent.click(screen.getByRole('button', { name: '无限' }));
    fireEvent.click(screen.getByRole('button', { name: '开始游戏' }));
    await tick(500);
    fireEvent.click(screen.getByRole('button', { name: 'C4' }));
    expect(fixtures.userState.guestData.quizHighScore).toBe(10);
    fireEvent.click(screen.getByRole('button', { name: '结束练习' }));
    expect(fixtures.update).toHaveBeenCalledExactlyOnceWith('quiz', 10, 1, 1);
    expect(screen.getByRole('heading', { name: '🎉 游戏结束' })).toBeInTheDocument();
  });

  it('clears pending playback and question countdowns on unmount', async () => {
    const view = render(<MemoryRouter><QuizMode /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '游戏设置' }));
    fireEvent.click(screen.getByRole('button', { name: '3秒' }));
    fireEvent.click(screen.getByRole('button', { name: '开始游戏' }));
    await tick(500);
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
