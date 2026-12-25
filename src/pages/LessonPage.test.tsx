import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readTraining, recordTraining } from '../features/training/records';
const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  settle: vi.fn(),
  record: vi.fn(),
  user: null as null | { id: string },
  play: vi.fn(),
  stop: vi.fn(),
  review: vi.fn(),
  streak: vi.fn(),
  achievements: vi.fn(),
}));
vi.mock('../features/catalog', () => ({ getPublicLesson: mocks.query, nextLessonId: () => 'next' }));
vi.mock('../features/lessons/enrich', () => ({ enrichLesson: (lesson: unknown) => lesson }));
vi.mock('../store/useUserStore', () => ({ useUserStore: () => ({ user: mocks.user }) }));
vi.mock('../hooks/useAudioPlayer', () => ({
  useAudioPlayer: () => ({ playNote: mocks.play, stopCurrentNote: mocks.stop }),
}));
vi.mock('../services/settlementService', () => ({ settleLesson: mocks.settle }));
vi.mock('../utils/reviewService', () => ({
  recordQuestionStat: mocks.record,
  updateReviewSchedule: mocks.review,
}));
vi.mock('../utils/achievementChecker', () => ({
  updateStreak: mocks.streak,
  checkAndUnlockAchievements: mocks.achievements,
}));
vi.mock('../components/game/LevelUpToast', () => ({ showLevelUpToast: vi.fn() }));
vi.mock('../components/game/TheorySection', () => ({
  TheorySection: ({ onComplete }: { onComplete: () => void }) => (
    <button onClick={onComplete}>开始练习</button>
  ),
}));
import { LessonPage } from './LessonPage';
const lesson = (questions: object[], extra = {}) => ({
  id: 'test',
  skill_id: 'skill',
  name: '测试课程',
  lesson_type: 'quiz',
  lesson_order: 1,
  xp_reward: 20,
  content: { type: 'quiz', passThreshold: 0.7, questions, ...extra },
});
const note = { type: 'identify', targetMidi: 60, options: [60, 62, 64, 65] };
const Location = () => <output data-testid="route">{useLocation().pathname}</output>;
const advance = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const mount = async (query = '') => {
  render(
    <MemoryRouter initialEntries={['/lesson/test' + query]}>
      <Location />
      <Routes>
        <Route path="/lesson/:lessonId" element={<LessonPage />} />
        <Route path="*" element={<div>下一页</div>} />
      </Routes>
    </MemoryRouter>,
  );
  await advance(0);
};
const listen = async () => {
  fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
  await advance(800);
};
const finish = async (answer = 'C4') => {
  await listen();
  fireEvent.click(screen.getByRole('button', { name: answer }));
  fireEvent.click(screen.getByRole('button', { name: '查看结果' }));
  await advance(0);
};
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  Object.values(mocks).forEach((mock) => {
    if (typeof mock === 'function' && 'mockReset' in mock) mock.mockReset();
  });
  mocks.user = null;
  mocks.query.mockResolvedValue(lesson([note]));
  mocks.play.mockResolvedValue(true);
  mocks.settle.mockResolvedValue({
    passed: true,
    firstCompletion: true,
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

describe('listen before judging', () => {
  it('blocks answers before successful audio and starts its clock only when playback starts', async () => {
    mocks.query.mockResolvedValue(lesson([note], { timeLimit: 1 }));
    await mount();
    expect(screen.getByRole('button', { name: 'C4' })).toBeDisabled();
    await advance(5000);
    expect(screen.queryByText('作答超时')).not.toBeInTheDocument();
    let resolve: (value: boolean) => void = () => {};
    mocks.play.mockImplementation(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
    await advance(2000);
    expect(screen.queryByText('作答超时')).not.toBeInTheDocument();
    await act(async () => resolve(true));
    await advance(1100);
    expect(screen.getByText('作答超时')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '查看结果' }));
    expect(screen.getByText(/0\/1 题正确/)).toBeInTheDocument();
  });
  it('leaves failed playback unscored and supports retry', async () => {
    mocks.play.mockResolvedValueOnce(false);
    await mount();
    await listen();
    expect(screen.getByRole('button', { name: 'C4' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('没有成功播放');
    await listen();
    expect(screen.getByRole('button', { name: 'C4' })).toBeEnabled();
  });
  it('accepts old basic and seventh-chord content after hearing it', async () => {
    mocks.query.mockResolvedValue(
      lesson([
        { type: 'chord_identify', chordType: 'maj7', rootMidi: 60, options: ['大七和弦', '小七和弦'] },
      ]),
    );
    await mount();
    fireEvent.click(screen.getByRole('button', { name: '播放题目' }));
    await advance(1300);
    fireEvent.click(screen.getByRole('button', { name: '大七和弦' }));
    fireEvent.click(screen.getByRole('button', { name: '查看结果' }));
    expect(readTraining('guest')[0].score).toBe(100);
  });
  it('offers a wrong-choice audio comparison and clears cross-question audio', async () => {
    mocks.query.mockResolvedValue(lesson([note, note]));
    await mount();
    await listen();
    fireEvent.click(screen.getByRole('button', { name: 'D4' }));
    expect(screen.getByRole('button', { name: '听我的选择' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '听我的选择' }));
    await advance(800);
    expect(mocks.play).toHaveBeenLastCalledWith(expect.closeTo(293.66, 1), 0.7, undefined, undefined, false);
    fireEvent.click(screen.getByRole('button', { name: '下一题' }));
    expect(screen.getByRole('button', { name: 'C4' })).toBeDisabled();
    expect(mocks.stop).toHaveBeenCalled();
  });
});

describe('local training and navigation', () => {
  it('saves guest results locally and continues without an account prompt', async () => {
    await mount();
    await finish();
    expect(readTraining('guest')[0]).toMatchObject({
      lessonId: 'test',
      score: 100,
      correct: 1,
      total: 1,
      wrong: [],
    });
    expect(screen.queryByText(/登录后/)).not.toBeInTheDocument();
    expect(mocks.settle).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '继续下一课' }));
    expect(screen.getByTestId('route')).toHaveTextContent('/lesson/next');
  });
  it('reviews original wrong indices without granting cloud completion', async () => {
    mocks.user = { id: 'user-1' };
    recordTraining('user-1', {
      lessonId: 'test',
      lessonName: '测试课程',
      skillId: 'skill',
      at: Date.now() - 100,
      score: 50,
      passed: false,
      correct: 1,
      total: 2,
      wrong: [1],
    });
    mocks.query.mockResolvedValue(lesson([note, { ...note, targetMidi: 62 }]));
    await mount('?mistakes=1');
    await finish('D4');
    expect(readTraining('user-1')[0]).toMatchObject({ review: true, score: 100, total: 1, wrong: [] });
    expect(mocks.settle).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '回到错音本' }));
    expect(screen.getByTestId('route')).toHaveTextContent('/notebook');
  });
  it('returns to an empty notebook without creating a completion', async () => {
    await mount('?mistakes=1');
    expect(screen.getByText('这节课暂时没有待订正题')).toBeInTheDocument();
    expect(readTraining('guest')).toHaveLength(0);
  });
  it('keeps normal review cloud settlement and returns to its queue', async () => {
    mocks.user = { id: 'user-1' };
    await mount('?mode=review');
    await finish();
    expect(mocks.settle).toHaveBeenCalledExactlyOnceWith('test', 100, 3);
    expect(readTraining('user-1')[0].review).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: '回到复习队列' }));
    expect(screen.getByTestId('route')).toHaveTextContent('/review');
  });
  it('makes the plan the primary return while retaining the next lesson', async () => {
    await mount('?plan=1');
    await finish();
    expect(screen.getByRole('button', { name: '继续下一课' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '查看今日计划' }));
    expect(screen.getByTestId('route')).toHaveTextContent('/learn');
  });
});

describe('cloud failures', () => {
  it('distinguishes unavailable content from a genuinely missing lesson', async () => {
    mocks.query.mockRejectedValueOnce(new Error('offline'));
    await mount();
    expect(screen.getByRole('heading', { name: '课程暂时无法加载' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }));
    await advance(0);
    expect(screen.getByRole('button', { name: '播放题目' })).toBeInTheDocument();
  });
  it('only displays cloud XP after the result is confirmed', async () => {
    mocks.user = { id: 'user-1' };
    mocks.settle.mockRejectedValueOnce(new Error('offline'));
    await mount();
    await finish();
    expect(screen.getByText('进度尚未同步')).toBeInTheDocument();
    expect(screen.queryByText(/\+20 XP/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重试保存' }));
    await advance(0);
    expect(screen.getByText(/\+20 XP/)).toBeInTheDocument();
    expect(mocks.settle).toHaveBeenCalledTimes(2);
  });
});
