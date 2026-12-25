import { act, renderHook, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePitchDetector } from './usePitchDetector';

class TestContext {
  static instances: TestContext[] = [];
  state = 'running';
  sampleRate = 48000;
  close = vi.fn(async () => { this.state = 'closed'; });
  createAnalyser = () => ({ fftSize: 0, smoothingTimeConstant: 0, getFloatTimeDomainData: (data: Float32Array) => data.fill(0) });
  createMediaStreamSource = () => ({ connect: vi.fn() });
  constructor() { TestContext.instances.push(this); }
}
const stream = () => {
  const track = { stop: vi.fn() };
  return { value: { getTracks: () => [track] } as unknown as MediaStream, track };
};
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
};

beforeEach(() => {
  TestContext.instances = [];
  vi.stubGlobal('AudioContext', TestContext);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('microphone lifecycle', () => {
  it('shares one pending request and closes its stream when stopped', async () => {
    const request = deferred<MediaStream>();
    vi.mocked(navigator.mediaDevices.getUserMedia).mockReturnValue(request.promise);
    const { result } = renderHook(() => usePitchDetector());
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    act(() => { first = result.current.startListening(); second = result.current.startListening(); });
    expect(first).toBe(second);
    await act(async () => { await Promise.resolve(); });
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledOnce();
    const audio = stream();
    await act(async () => { request.resolve(audio.value); await first; });
    expect(result.current.isListening).toBe(true);
    act(() => result.current.stopListening());
    expect(audio.track.stop).toHaveBeenCalledOnce();
    expect(TestContext.instances[0].state).toBe('closed');
  });

  it('stops a late grant after unmount instead of restarting capture', async () => {
    const request = deferred<MediaStream>();
    vi.mocked(navigator.mediaDevices.getUserMedia).mockReturnValue(request.promise);
    const { result, unmount } = renderHook(() => usePitchDetector());
    let started!: Promise<boolean>;
    await act(async () => { started = result.current.startListening(); await Promise.resolve(); });
    unmount();
    const audio = stream();
    await act(async () => { request.resolve(audio.value); expect(await started).toBe(false); });
    expect(audio.track.stop).toHaveBeenCalled();
    expect(TestContext.instances[0].state).toBe('closed');
  });

  it('handles denied permission without leaking a context or promise rejection', async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    const { result } = renderHook(() => usePitchDetector());
    await act(async () => { expect(await result.current.startListening()).toBe(false); });
    expect(result.current.error).toContain('权限被拒绝');
    expect(result.current.isStarting).toBe(false);
    expect(TestContext.instances[0].state).toBe('closed');
  });

  it('times out and releases a subsequent late grant', async () => {
    vi.useFakeTimers();
    const request = deferred<MediaStream>();
    vi.mocked(navigator.mediaDevices.getUserMedia).mockReturnValue(request.promise);
    const { result } = renderHook(() => usePitchDetector());
    let started!: Promise<boolean>;
    await act(async () => { started = result.current.startListening(); await Promise.resolve(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); expect(await started).toBe(false); });
    expect(result.current.error).toContain('超时');
    const audio = stream();
    await act(async () => { request.resolve(audio.value); await Promise.resolve(); });
    expect(audio.track.stop).toHaveBeenCalled();
    expect(TestContext.instances[0].state).toBe('closed');
  });
});
