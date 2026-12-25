import { expect, it, vi } from 'vitest';
import { getCatalog, getPublicLesson, nextLessonId, refreshCatalog } from './catalog';
const from = vi.hoisted(() => vi.fn());
vi.mock('../lib/supabase', () => ({ supabase: { from } }));
it('opens the full offline catalog and handles an aborted navigation without a request', async () => {
  const signal = new AbortController().signal;
  const { lessons, skills } = getCatalog();
  expect(lessons).toHaveLength(51);
  expect(skills).toHaveLength(12);
  for (const l of lessons) expect(await getPublicLesson(l.id, signal)).toBe(l);
  expect(nextLessonId('single_note_1_l1')).toBe('single_note_1_l2');
  expect(nextLessonId('single_note_1_l5')).toBeNull();
  const c = new AbortController();
  c.abort();
  await expect(getPublicLesson('single_note_1_l1', c.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(from).not.toHaveBeenCalled();
});
it('keeps usable local lessons on bad responses and shares a single retry', async () => {
  const before = getCatalog();
  let broken = true;
  from.mockImplementation((table: 'skills' | 'lessons') => ({
    select: () => ({
      order: () => ({
        abortSignal: async () => ({
          data: broken && table === 'lessons' ? [{ content: { questions: [] } }] : before[table],
          error: null,
        }),
      }),
    }),
  }));
  await expect(refreshCatalog(true)).rejects.toThrow();
  expect(getCatalog()).toBe(before);
  broken = false;
  await Promise.all([refreshCatalog(true), refreshCatalog(true)]);
  expect(from).toHaveBeenCalledTimes(4);
  await refreshCatalog();
  expect(from).toHaveBeenCalledTimes(4);
  expect(getCatalog().lessons).toHaveLength(51);
});
