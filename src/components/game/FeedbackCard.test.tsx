import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FeedbackCard } from './FeedbackCard';
afterEach(cleanup);
it('lets a learner compare the chosen and correct sound', () => {
  const chosen = vi.fn(),
    correct = vi.fn();
  render(
    <FeedbackCard
      isCorrect={false}
      userAnswer="D4"
      correctAnswer="C4"
      onPlayUser={chosen}
      onPlayCorrect={correct}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '听我的选择' }));
  fireEvent.click(screen.getByRole('button', { name: '重听正确答案' }));
  expect(chosen).toHaveBeenCalledOnce();
  expect(correct).toHaveBeenCalledOnce();
});
it('prevents competing replay requests while audio is loading or playing', () => {
  render(
    <FeedbackCard
      isCorrect={false}
      userAnswer="D4"
      correctAnswer="C4"
      onPlayUser={() => {}}
      onPlayCorrect={() => {}}
      playbackBusy
    />,
  );
  expect(screen.getAllByRole('button').every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
});
