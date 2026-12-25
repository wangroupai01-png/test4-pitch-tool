import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useAudioPlayer } from './useAudioPlayer';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('retains simultaneous voices and cancels delayed samples after stop or unmount', async () => {
  vi.useFakeTimers();
  const started = vi.fn();
  const disconnected = vi.fn();
  // No sound output or network access. The one-frame activation buffer is ignored.
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    createBuffer() { return { length: 1 }; }
    decodeAudioData() { return Promise.resolve({ length: 2 }); }
    createBufferSource() {
      return {
        buffer: { length: 0 },
        connect: vi.fn(), disconnect: disconnected, stop: vi.fn(),
        start() { if (this.buffer.length > 1) started(); },
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(), disconnect: vi.fn(),
      };
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  const { result, unmount } = renderHook(() => useAudioPlayer());
  const { playNote, stopCurrentNote } = result.current;
  const interrupted = playNote(440);
  stopCurrentNote();
  await interrupted;
  expect(started).not.toHaveBeenCalled();
  await Promise.all([playNote(440), playNote(660, 1, undefined, undefined, true)]);
  expect(started).toHaveBeenCalledTimes(2);
  stopCurrentNote();
  await vi.advanceTimersByTimeAsync(70);
  expect(disconnected).toHaveBeenCalledTimes(2);
  const pending = playNote(220);
  unmount();
  await pending;
  expect(started).toHaveBeenCalledTimes(2);
});
