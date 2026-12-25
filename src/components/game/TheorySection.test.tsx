import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { TheorySection } from './TheorySection';
import type { TheoryContent } from './TheorySection';
const { playNote, stopCurrentNote } = vi.hoisted(() => ({ playNote: vi.fn(), stopCurrentNote: vi.fn() }));
vi.mock('../../hooks/useAudioPlayer', () => ({
  useAudioPlayer: () => ({ playNote, stopCurrentNote, isReady: true, error: null }),
}));
const theory: TheoryContent = {
  title: '听清两个参照音',
  content: '## 先听再选\n把中央C作为参照，再比较D。',
  guidedPractice: [
    {
      prompt: '辨认第一个参照',
      example: { label: '第一题', midi: 60 },
      choices: ['C4', 'D4'],
      answer: 'C4',
      explanation: 'C4是中央C。',
    },
    {
      prompt: '辨认第二个参照',
      example: { label: '第二题', midi: 62 },
      choices: ['C4', 'D4'],
      answer: 'D4',
      explanation: 'D比C高两个半音。',
    },
  ],
};
const open = (content = theory, complete = vi.fn()) =>
  render(
    <MemoryRouter>
      <TheorySection theory={content} lessonName="首课" onComplete={complete} />
    </MemoryRouter>,
  );
beforeEach(() => {
  playNote.mockReset();
  stopCurrentNote.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('theory audio and guided practice', () => {
  it('keeps choices and independent quiz locked when audio startup is cancelled', async () => {
    playNote.mockResolvedValue(false);
    open();
    fireEvent.click(screen.getByRole('button', { name: '播放这次示范' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'C4' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /完成示范后/ })).toBeDisabled();
  });
  it('provides explanations after each practice answer before unlocking the independent quiz', async () => {
    playNote.mockResolvedValue(true);
    const complete = vi.fn();
    open(theory, complete);
    fireEvent.click(screen.getByRole('button', { name: '播放这次示范' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'D4' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'D4' }));
    expect(screen.getByRole('status')).toHaveTextContent('答案是C4');
    fireEvent.click(screen.getByRole('button', { name: /下一道示范练习/ }));
    fireEvent.click(screen.getByRole('button', { name: '播放这次示范' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'D4' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'D4' }));
    fireEvent.click(screen.getByRole('button', { name: /结束示范/ }));
    fireEvent.click(screen.getByRole('button', { name: '开始独立测验' }));
    expect(complete).toHaveBeenCalledTimes(1);
  });
  it('waits for the first chord voice to start before layering the other three voices', async () => {
    let start: (value: boolean) => void = () => {};
    playNote
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            start = resolve;
          }),
      )
      .mockResolvedValue(true);
    open({
      title: '大七和弦',
      content: '比较四个音。',
      audioExamples: [{ label: '大七和弦示范', midi: 60, chordType: 'maj7' }],
    });
    fireEvent.click(screen.getByRole('button', { name: /大七和弦示范/ }));
    expect(playNote).toHaveBeenCalledTimes(1);
    await act(async () => {
      start(true);
    });
    expect(playNote).toHaveBeenCalledTimes(4);
    expect(playNote.mock.calls.slice(1).every((call) => call[4] === true)).toBe(true);
    expect(playNote.mock.calls.map((call) => Math.round(69 + 12 * Math.log2(call[0] / 440)))).toEqual([
      60, 64, 67, 71,
    ]);
  });
});
