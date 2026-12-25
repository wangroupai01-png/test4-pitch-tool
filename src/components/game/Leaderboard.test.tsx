import { act, fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Leaderboard } from './Leaderboard';

const { from, quizResponse } = vi.hoisted(() => {
  let resolve: (value: unknown) => void = () => {};
  const promise = new Promise(value => { resolve = value; });
  return { from: vi.fn(), quizResponse: { promise, resolve: (value: unknown) => resolve(value) } };
});
vi.mock('../../lib/supabase', () => ({ supabase: { from } }));
afterEach(cleanup);

describe('leaderboard response order', () => {
  it('keeps the selected mode when an earlier request finishes later', async () => {
    from.mockImplementation(() => {
      const chain: any = {};
      chain.select = () => chain;
      chain.eq = (_field: string, mode: string) => { chain.mode = mode; return chain; };
      chain.order = () => chain;
      chain.limit = () => chain.mode === 'quiz' ? quizResponse.promise : Promise.resolve({ data: [{ id: 'sing', user_id: 'friend', best_score: 999 }], error: null });
      chain.in = () => Promise.resolve({ data: [{ id: 'friend', username: 'Alice' }], error: null });
      return chain;
    });
    render(<Leaderboard isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '哼唱闯关' }));
    await screen.findByText('999');
    await act(async () => { quizResponse.resolve({ data: [{ id: 'quiz', user_id: 'friend', best_score: 100 }], error: null }); });
    await waitFor(() => expect(screen.getByText('999')).toBeInTheDocument());
    expect(screen.queryByText('100')).not.toBeInTheDocument();
  });
});
