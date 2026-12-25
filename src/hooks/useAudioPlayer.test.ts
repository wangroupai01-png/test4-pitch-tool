import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_SAMPLE_TIMEOUT_MS, useAudioPlayer, warmKeyboard, setCurrentInstrument } from './useAudioPlayer';

const started = vi.fn();
const disconnected = vi.fn();
let rejectStart = false;
class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state = 'running';
  currentTime = 0;
  constructor() { FakeAudioContext.instances.push(this); }
  createBuffer() { return { length: 1 }; }
  decodeAudioData() { return Promise.resolve({ length: 2 }); }
  createBufferSource() {
    return { buffer: { length: 0 }, playbackRate: { value: 1 }, connect: vi.fn(), disconnect: disconnected, stop: vi.fn(),
      start() { if (rejectStart) throw new Error('fixture'); if (this.buffer.length > 1) started('sample', this.playbackRate.value); } };
  }
  createOscillator() {
    return { type: 'sine', frequency: { setValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: disconnected,
      stop: vi.fn(), start() { if (rejectStart) throw new Error('fixture'); started('fallback'); } };
  }
  createGain() {
    return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
  }
}
const response = () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
beforeEach(() => {
  vi.useFakeTimers();
  started.mockClear(); disconnected.mockClear(); rejectStart = false;
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response()));
});
afterEach(() => {
  cleanup();
  FakeAudioContext.instances.forEach((ctx) => { ctx.state = 'closed'; });
  vi.useRealTimers(); vi.unstubAllGlobals();
});

describe('instant keyboard preview', () => {
  afterEach(() => setCurrentInstrument('acoustic_grand_piano'));

  it('starts every cold press immediately, then reuses the selected instrument without replaying late notes', async () => {
    let resolve!: (value: Response) => void;
    vi.mocked(fetch).mockReturnValue(new Promise((done) => { resolve = done; }));
    setCurrentInstrument('electric_guitar_clean');
    warmKeyboard();
    warmKeyboard();
    const { result } = renderHook(() => useAudioPlayer({ instantPreview: true }));
    const press = async (hz: number) => {
      await act(async () => { expect(await result.current.playNote(hz)).toBe(true); });
      expect(result.current.isLoading).toBe(false);
    };
    await press(261.6256);
    await press(277.1826);
    expect(started.mock.calls).toEqual([['fallback'], ['fallback']]);
    expect(fetch).toHaveBeenCalledTimes(5);
    await act(async () => { resolve(response() as Response); await vi.advanceTimersByTimeAsync(1250); });
    expect(started).toHaveBeenCalledTimes(2);
    await press(277.1826);
    expect(started).toHaveBeenLastCalledWith('sample', 2 ** (1 / 12));
    await press(261.6256);
    expect(started).toHaveBeenLastCalledWith('sample', 1);
    expect(fetch).toHaveBeenCalledTimes(5);
    setCurrentInstrument('violin');
    await press(261.6256);
    expect(started).toHaveBeenLastCalledWith('fallback');
    await press(261.6256);
    expect(started).toHaveBeenLastCalledWith('sample', 1);
  });

  it('keeps the lesson deadline while a keyboard sample is warming and shares the late result', async () => {
    let resolve!: (value: Response) => void;
    vi.mocked(fetch).mockReturnValue(new Promise((done) => { resolve = done; }));
    setCurrentInstrument('cello');
    warmKeyboard();
    const { result } = renderHook(() => useAudioPlayer());
    let played!: Promise<boolean>;
    act(() => { played = result.current.playNote(440); });
    await act(async () => { await vi.advanceTimersByTimeAsync(AUDIO_SAMPLE_TIMEOUT_MS); expect(await played).toBe(true); });
    expect(started).toHaveBeenLastCalledWith('fallback');
    await act(async () => { resolve(response() as Response); await vi.advanceTimersByTimeAsync(500); });
    expect(started).toHaveBeenCalledOnce();
    await act(async () => { await result.current.playNote(440); });
    expect(started).toHaveBeenLastCalledWith('sample', 1);
    expect(fetch).toHaveBeenCalledTimes(5);
  });
});

describe('bounded, cancellable note playback', () => {
  it('retains simultaneous chord voices and suppresses superseded and unmounted requests', async () => {
    const { result, unmount } = renderHook(() => useAudioPlayer());
    let interrupted!: Promise<boolean>;
    await act(async () => { interrupted = result.current.playNote(440); result.current.stopCurrentNote(); expect(await interrupted).toBe(false); });
    expect(started).not.toHaveBeenCalled();
    await act(async () => { expect(await Promise.all([result.current.playNote(440), result.current.playNote(660, 1, undefined, undefined, true)])).toEqual([true, true]); });
    expect(started).toHaveBeenCalledTimes(2);
    act(() => result.current.stopCurrentNote());
    expect(disconnected).toHaveBeenCalledTimes(2);
    let pending!: Promise<boolean>;
    act(() => { pending = result.current.playNote(220); });
    unmount();
    expect(await pending).toBe(false);
    expect(started).toHaveBeenCalledTimes(2);
  });

  it('falls back within the short deadline and caches the unavailable sample', async () => {
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useAudioPlayer());
    let played!: Promise<boolean>;
    act(() => { played = result.current.playNote(261.6256); });
    await act(async () => { await vi.advanceTimersByTimeAsync(AUDIO_SAMPLE_TIMEOUT_MS - 1); });
    expect(started).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); expect(await played).toBe(true); });
    expect(started).toHaveBeenCalledWith('fallback');
    expect(result.current.notice).toContain('基础音');
    await act(async () => { expect(await result.current.playNote(261.6256)).toBe(true); });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('shares a pending request across players without cancelling the remaining listener', async () => {
    let resolve!: (response: any) => void;
    vi.mocked(fetch).mockReturnValue(new Promise((done) => { resolve = done; }));
    const first = renderHook(() => useAudioPlayer());
    const second = renderHook(() => useAudioPlayer());
    let a!: Promise<boolean>; let b!: Promise<boolean>;
    act(() => { a = first.result.current.playNote(293.6648); b = second.result.current.playNote(293.6648); });
    expect(fetch).toHaveBeenCalledOnce();
    act(() => first.result.current.stopCurrentNote());
    await act(async () => { resolve(response()); expect(await a).toBe(false); expect(await b).toBe(true); });
    expect(started).toHaveBeenCalledTimes(1);
  });

  it('does not report playback when the context suspends during sample loading', async () => {
    let resolve!: (response: any) => void;
    vi.mocked(fetch).mockReturnValue(new Promise((done) => { resolve = done; }));
    const { result } = renderHook(() => useAudioPlayer());
    let playback!: Promise<boolean>;
    act(() => { playback = result.current.playNote(349.2282); });
    FakeAudioContext.instances[FakeAudioContext.instances.length - 1].state = 'suspended';
    await act(async () => { resolve(response()); expect(await playback).toBe(false); });
    expect(started).not.toHaveBeenCalled();
    expect(result.current.error).toContain('重新播放');
  });

  it('returns false and an actionable error if no source can start', async () => {
    rejectStart = true;
    const { result } = renderHook(() => useAudioPlayer());
    await act(async () => { expect(await result.current.playNote(329.6276)).toBe(false); });
    expect(result.current.error).toContain('重新播放');
    expect(result.current.isLoading).toBe(false);
  });
});
