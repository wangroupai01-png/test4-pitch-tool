import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adaptQuestion } from './content';
const mocks = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  play: vi.fn(),
  stopNote: vi.fn(),
  pitch: null as null | { midi: number; cents: number },
  error: null as string | null,
}));
vi.mock('../../hooks/usePitchDetector', () => ({
  usePitchDetector: () => ({
    pitch: mocks.pitch,
    isListening: !!mocks.pitch,
    startListening: mocks.start,
    stopListening: mocks.stop,
    error: mocks.error,
  }),
}));
vi.mock('../../hooks/useAudioPlayer', () => ({
  useAudioPlayer: () => ({ playNote: mocks.play, stopCurrentNote: mocks.stopNote }),
}));
vi.mock('../../components/game/PitchVisualizer', () => ({ PitchVisualizer: () => <div>音高显示</div> }));
import { LessonSingingExercise } from './LessonSingingExercise';
const advance = async (time: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(time);
  });
beforeEach(() => {
  vi.useFakeTimers();
  mocks.start.mockReset().mockResolvedValue(true);
  mocks.stop.mockReset();
  mocks.play.mockReset().mockResolvedValue(true);
  mocks.pitch = null;
  mocks.error = null;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('singing exercises', () => {
  it('keeps a denied microphone attempt unscored and lets the user retry', async () => {
    mocks.start.mockResolvedValue(false);
    const done = vi.fn();
    render(
      <LessonSingingExercise
        question={adaptQuestion({ type: 'hold', targetMidi: 60 }, true)}
        onComplete={done}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '开始跟唱' }));
    await advance(0);
    expect(screen.getByRole('alert')).toHaveTextContent('本题未计分');
    expect(screen.queryByText(/正在录音/)).not.toBeInTheDocument();
    await advance(15000);
    expect(done).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '开始跟唱' })).toBeInTheDocument();
  });
  it('shows and assesses every note in an existing multi-note question', async () => {
    const question = adaptQuestion({ type: 'sing_sequence', notes: [60, 64], tolerance: 35 }, true);
    const done = vi.fn();
    const view = render(<LessonSingingExercise question={question} onComplete={done} />);
    expect(screen.getByText('C4 → E4')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '开始跟唱' }));
    await advance(0);
    mocks.pitch = { midi: 60, cents: 0 };
    view.rerender(<LessonSingingExercise question={question} onComplete={done} />);
    await advance(5300 + 1350);
    mocks.pitch = { midi: 64, cents: 0 };
    view.rerender(<LessonSingingExercise question={question} onComplete={done} />);
    await advance(1500);
    expect(screen.getByText('每个音都已达标')).toBeInTheDocument();
    expect(screen.getByText('第 2/2 个音')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '继续' }));
    fireEvent.click(screen.getByRole('button', { name: '继续' }));
    expect(done).toHaveBeenCalledExactlyOnceWith(true);
  });
  it('counts silence as a failed assessment rather than dropping its samples', async () => {
    const done = vi.fn();
    render(
      <LessonSingingExercise
        question={adaptQuestion({ type: 'hold', targetMidi: 60, duration: 1000 }, true)}
        onComplete={done}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '开始跟唱' }));
    await advance(6500);
    expect(screen.getByText('看看哪个音还需要调整')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '继续' }));
    expect(done).toHaveBeenCalledExactlyOnceWith(false);
  });
  it('cancels an in-flight microphone request without continuing into recording', async () => {
    let resolve: (value: boolean) => void = () => {};
    mocks.start.mockImplementation(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    render(
      <LessonSingingExercise
        question={adaptQuestion({ type: 'hold', targetMidi: 60 }, true)}
        onComplete={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '开始跟唱' }));
    mocks.stopNote.mockClear();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(mocks.stopNote).toHaveBeenCalledOnce();
    await act(async () => resolve(true));
    await advance(10000);
    expect(screen.queryByText(/正在录音/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '开始跟唱' })).toBeInTheDocument();
    expect(mocks.stop).toHaveBeenCalled();
  });
});

describe('targeted practice', () => {
  it('rehearses just the failed note and preserves the other note result', async () => {
    const question = adaptQuestion({ type: 'sing_sequence', notes: [60, 64], tolerance: 30 }, true);
    const done = vi.fn();
    mocks.pitch = { midi: 60, cents: 0 };
    const view = render(<LessonSingingExercise question={question} onComplete={done} />);
    fireEvent.click(screen.getByRole('button', { name: '开始跟唱' }));
    await advance(8300);
    expect(screen.getByText(/整体偏低约 400 音分/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '单独练第 2 个音' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '单独练第 2 个音' }));
    mocks.pitch = { midi: 64, cents: 0 };
    view.rerender(<LessonSingingExercise question={question} onComplete={done} />);
    await advance(6000);
    expect(screen.getByText('每个音都已达标')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '继续' }));
    expect(done).toHaveBeenCalledExactlyOnceWith(true);
  });
  it('does not start scoring when the demonstration fails to play', async () => {
    mocks.play.mockResolvedValue(false);
    const done = vi.fn();
    render(
      <LessonSingingExercise
        question={adaptQuestion({ type: 'hold', targetMidi: 60 }, true)}
        onComplete={done}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '开始跟唱' }));
    await advance(10000);
    expect(screen.getByRole('alert')).toHaveTextContent('示范音暂时无法播放');
    expect(done).not.toHaveBeenCalled();
  });
});
