import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  settle: vi.fn(),
  record: vi.fn(),
  user: null as null | { id: string },
  play: vi.fn(),
  stopNote: vi.fn(),
  cache: vi.fn(),
  review: vi.fn(),
  streak: vi.fn(),
  achievements: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ abortSignal: () => ({ maybeSingle: mocks.query }) }) }) }),
  },
}));
vi.mock('../store/useUserStore', () => ({ useUserStore: () => ({ user: mocks.user }) }));
vi.mock('../hooks/useAudioPlayer', () => ({ useAudioPlayer: () => ({ playNote: mocks.play, stopCurrentNote: mocks.stopNote }) }));
vi.mock('../services/settlementService', () => ({ settleLesson: mocks.settle }));
vi.mock('../utils/reviewService', () => ({
  recordQuestionStat: mocks.record,
  updateReviewSchedule: mocks.review,
}));
vi.mock('../utils/achievementChecker', () => ({
  updateStreak: mocks.streak,
  checkAndUnlockAchievements: mocks.achievements,
}));
vi.mock('./Learn', () => ({ clearLearnCache: mocks.cache }));
vi.mock('../components/game/LevelUpToast', () => ({ showLevelUpToast: vi.fn() }));
vi.mock('../components/auth/LoginPrompt', () => ({
  LoginPrompt: () => null,
  incrementGuestCompletedLessons: () => 1,
  shouldShowLoginPrompt: () => false,
  markLoginPromptShown: vi.fn(),
}));
vi.mock('../components/game/TheorySection', () => ({
  TheorySection: ({ onComplete }: { onComplete: () => void }) => <button onClick={onComplete}>跳过</button>,
}));
import { LessonPage } from './LessonPage';

const lesson = (question: object, extra = {}) => ({
  id: 'test',
  skill_id: 'skill',
  name: '测试课程',
  lesson_type: 'quiz',
  lesson_order: 1,
  xp_reward: 20,
  content: { type: 'quiz', passThreshold: 0.7, questions: [question], ...extra },
});
const note = { type: 'identify', targetMidi: 60, options: [60, 62, 64, 65] };
const mount = async () => {
  render(
    <MemoryRouter initialEntries={['/lesson/test']}>
      <Routes>
        <Route path="/lesson/:lessonId" element={<LessonPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
};
const advance = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  Object.values(mocks).forEach((mock) => {
    if (typeof mock === 'function' && 'mockReset' in mock) mock.mockReset();
  });
  mocks.user = null;
  mocks.query.mockResolvedValue({ data: lesson(note), error: null });
  mocks.settle.mockResolvedValue({
    passed: true,
    firstCompletion: true,
    skillFirstCompletion: false,
    nextLessonId: 'next',
    totalXp: 20,
    currentLevel: 1,
    levelUp: false,
  });
  [mocks.record, mocks.review, mocks.streak, mocks.achievements].forEach((mock) =>
    mock.mockResolvedValue(undefined),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('lesson failure recovery and historical content', () => {
  it('renders basic chords as words and accepts the right choice', async () => {
    mocks.query.mockResolvedValue({
      data: lesson({
        type: 'chord',
        chordType: 'major',
        rootMidi: 60,
        answer: '大三和弦',
        options: ['大三和弦', '小三和弦'],
      }),
      error: null,
    });
    await mount();
    expect(screen.queryByText('undefinedNaN')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '大三和弦' }));
    await advance(1550);
    expect(screen.getByText('课程完成！')).toBeInTheDocument();
    expect(screen.getByText('1 / 1 正确')).toBeInTheDocument();
  });
  it('accepts a seventh chord even when the old content has no answer field', async () => {
    mocks.query.mockResolvedValue({
      data: lesson({
        type: 'chord_identify',
        chordType: 'maj7',
        rootMidi: 60,
        options: ['大七和弦', '小七和弦'],
      }),
      error: null,
    });
    await mount();
    fireEvent.click(screen.getByRole('button', { name: '大七和弦' }));
    await advance(1550);
    expect(screen.getByText('1 / 1 正确')).toBeInTheDocument();
  });
  it('provides visible timeout feedback and a working continuation', async () => {
    mocks.query.mockResolvedValue({ data: lesson(note, { timeLimit: 1 }), error: null });
    await mount();
    await advance(1100);
    expect(screen.getByText('作答超时')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '继续' }));
    expect(screen.getByText('0 / 1 正确')).toBeInTheDocument();
  });
  it('distinguishes an unavailable API from an absent lesson and allows retry', async () => {
    mocks.query.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    await mount();
    expect(screen.getByRole('heading', { name: '课程暂时无法加载' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '课程未找到' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }));
    await advance(0);
    expect(screen.getByRole('button', { name: 'C4' })).toBeInTheDocument();
  });
  it('shows missing content only when the API returns no row', async () => {
    mocks.query.mockResolvedValue({ data: null, error: null });
    await mount();
    expect(screen.getByRole('heading', { name: '课程未找到' })).toBeInTheDocument();
  });
});

describe('lesson settlement', () => {
  it('never displays awarded XP on failure and can retry the same result', async () => {
    mocks.user = { id: 'user-1' };
    mocks.settle.mockRejectedValueOnce(new Error('offline'));
    const refresh = vi.fn();
    window.addEventListener('mc:xp-updated', refresh);
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'C4' }));
    await advance(1550);
    expect(screen.getByText('进度尚未保存')).toBeInTheDocument();
    expect(screen.queryByText('+20 XP')).not.toBeInTheDocument();
    expect(screen.queryByText('课程完成！')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重试保存' }));
    await advance(0);
    expect(screen.getByText('+20 XP')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '下一关' })).toBeInTheDocument();
    expect(mocks.settle.mock.calls).toEqual([
      ['test', 100, 3],
      ['test', 100, 3],
    ]);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith('user-1', 'note', '60', true);
    expect(refresh).toHaveBeenCalledOnce();
    window.removeEventListener('mc:xp-updated', refresh);
  });
  it('does not promise another XP reward on a repeated completed lesson', async () => {
    mocks.user = { id: 'user-1' };
    mocks.settle.mockResolvedValue({
      passed: true,
      firstCompletion: false,
      totalXp: null,
      currentLevel: null,
      levelUp: false,
      nextLessonId: 'next',
    });
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'C4' }));
    await advance(1550);
    expect(screen.getByText('练习已保存，首次通关奖励已领取')).toBeInTheDocument();
    expect(screen.queryByText('+20 XP')).not.toBeInTheDocument();
  });
  it('does not submit or record cloud scores for guests', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'C4' }));
    await advance(1550);
    expect(mocks.settle).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
  });
});
