import { useRef, useEffect, useCallback, useSyncExternalStore, useState } from 'react';

// Singleton AudioContext
let globalAudioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext => {
  if (!globalAudioContext || globalAudioContext.state === 'closed') {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    globalAudioContext = new AudioContextClass();
  }
  return globalAudioContext;
};

// iOS 音频激活：必须在用户交互时同步调用
let audioActivated = false;

const activateAudioOnUserInteraction = () => {
  if (audioActivated) return;
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => { audioActivated = ctx.state === 'running'; }).catch(() => {});
    } else audioActivated = ctx.state === 'running';
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, 1, 22050);
    source.connect(ctx.destination);
    source.onended = () => source.disconnect();
    source.start(0);
  } catch { /* The player reports an actionable error when playback is requested. */ }
};

// 在页面首次用户交互时激活音频
if (typeof window !== 'undefined') {
  const activationEvents = ['touchstart', 'touchend', 'mousedown', 'click', 'keydown'];
  
  const handleFirstInteraction = () => {
    activateAudioOnUserInteraction();
    // 移除监听器，只需激活一次
    activationEvents.forEach(event => {
      document.removeEventListener(event, handleFirstInteraction, true);
    });
  };
  
  activationEvents.forEach(event => {
    document.addEventListener(event, handleFirstInteraction, true);
  });
}

// 可用乐器列表
export const INSTRUMENTS = {
  acoustic_grand_piano: { name: '钢琴', icon: '🎹', category: '键盘' },
  acoustic_guitar_nylon: { name: '古典吉他', icon: '🎸', category: '弦乐' },
  acoustic_guitar_steel: { name: '民谣吉他', icon: '🎸', category: '弦乐' },
  electric_guitar_clean: { name: '电吉他', icon: '🎸', category: '弦乐' },
  violin: { name: '小提琴', icon: '🎻', category: '弦乐' },
  cello: { name: '大提琴', icon: '🎻', category: '弦乐' },
  flute: { name: '长笛', icon: '🎵', category: '管乐' },
  clarinet: { name: '单簧管', icon: '🎵', category: '管乐' },
  soprano_sax: { name: '萨克斯', icon: '🎷', category: '管乐' },
  trumpet: { name: '小号', icon: '🎺', category: '铜管' },
  trombone: { name: '长号', icon: '🎺', category: '铜管' },
  vibraphone: { name: '颤音琴', icon: '🎶', category: '打击' },
  marimba: { name: '马林巴', icon: '🥁', category: '打击' },
  xylophone: { name: '木琴', icon: '🎶', category: '打击' },
  music_box: { name: '音乐盒', icon: '🎵', category: '特殊' },
  celesta: { name: '钢片琴', icon: '🔔', category: '特殊' },
} as const;

export type InstrumentId = keyof typeof INSTRUMENTS;

const listeners = new Set<() => void>();
const lookupInstrument = (value: string | null): InstrumentId =>
  value && Object.hasOwn(INSTRUMENTS, value) ? value as InstrumentId : 'acoustic_grand_piano';

let currentInstrument: InstrumentId = 'acoustic_grand_piano';
try { currentInstrument = lookupInstrument(localStorage.getItem('preferredInstrument')); }
catch { /* Private browsing may disable storage. */ }

export const getCurrentInstrument = () => currentInstrument;
const notify = (instrument: InstrumentId) => {
  currentInstrument = instrument;
  listeners.forEach(fn => fn());
};

const handleStorage = (event: StorageEvent) => {
  if (event.key === 'preferredInstrument') notify(lookupInstrument(event.newValue));
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener('storage', handleStorage);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener('storage', handleStorage);
  };
};

export const useCurrentInstrument = () => useSyncExternalStore(subscribe, getCurrentInstrument);
export const setCurrentInstrument = (instrument: InstrumentId) => {
  notify(instrument);
  try { localStorage.setItem('preferredInstrument', instrument); }
  catch { /* The selection still applies for this session. */ }
};

// Cache for loaded audio buffers - 按乐器分类
const audioBufferCache: Map<string, AudioBuffer> = new Map();

// Note names for MIDI to note conversion
const NOTE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// Convert MIDI number to note name for the soundfont URL
const midiToNoteName = (midi: number): string => {
  const noteIndex = midi % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[noteIndex]}${octave}`;
};

// Soundfont URL base - 使用 jsDelivr CDN 加速（比 GitHub Pages 快 2-3 倍）
const SOUNDFONT_BASE = 'https://cdn.jsdelivr.net/gh/gleitz/midi-js-soundfonts@gh-pages/FluidR3_GM/';

// Load a sample for a given MIDI note and instrument
export const AUDIO_SAMPLE_TIMEOUT_MS = 900;
const pendingSamples = new Map<string, Promise<AudioBuffer | null>>();
const unavailableUntil = new Map<string, number>();

// An interactive preview can keep warming in the background. A lesson that
// shares that request must retain its own, much shorter playback deadline.
async function withinLessonDeadline(pending: Promise<AudioBuffer | null>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([pending, new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), AUDIO_SAMPLE_TIMEOUT_MS);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

const loadInstrumentSample = (midi: number, instrument: InstrumentId = currentInstrument, background = false): Promise<AudioBuffer | null> => {
  const clampedMidi = Math.max(21, Math.min(108, midi));
  const key = `${instrument}:${clampedMidi}`;
  const cached = audioBufferCache.get(key);
  if (cached) { audioBufferCache.delete(key); audioBufferCache.set(key, cached); return Promise.resolve(cached); }
  const pending = pendingSamples.get(key);
  if (pending) return background ? pending : withinLessonDeadline(pending);
  if ((unavailableUntil.get(key) ?? 0) > Date.now()) return Promise.resolve(null);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => { controller.abort(); resolve(null); }, background ? 6000 : AUDIO_SAMPLE_TIMEOUT_MS);
  });
  const request = (async () => {
    try {
      const ctx = getAudioContext();
      const response = await fetch(`${SOUNDFONT_BASE}${instrument}-mp3/${midiToNoteName(clampedMidi)}.mp3`, { signal: controller.signal });
      if (!response.ok) return null;
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      if (controller.signal.aborted) return null;
      audioBufferCache.set(key, buffer);
      if (audioBufferCache.size > 96) audioBufferCache.delete(audioBufferCache.keys().next().value!);
      return buffer;
    } catch { return null; }
  })();
  const shared = Promise.race([request, deadline]).then((buffer) => {
    if (!buffer) unavailableUntil.set(key, Date.now() + 20_000);
    return buffer;
  }).finally(() => {
    clearTimeout(timer);
    pendingSamples.delete(key);
  });
  pendingSamples.set(key, shared);
  return shared;
};

// Five samples cover C4–C5. Adjacent keys transpose by at most a semitone.
// Pitch-shifted buffers never enter the exact-note cache used for lessons.
const keyboardSamples = [60, 63, 66, 69, 72];
export function warmKeyboard() {
  for (const midi of keyboardSamples) void loadInstrumentSample(midi, currentInstrument, true);
}

function keyboardVoice(midi: number, instrument: InstrumentId) {
  const exact = audioBufferCache.get(`${instrument}:${midi}`);
  if (exact) return { buffer: exact, rate: 1 };
  const anchor = Math.round(midi / 3) * 3;
  const buffer = audioBufferCache.get(`${instrument}:${anchor}`);
  if (!buffer) void loadInstrumentSample(anchor, instrument, true);
  return { buffer, rate: 2 ** ((midi - anchor) / 12) };
}

// Preload common notes for an instrument with progress callback
const preloadCommonNotes = async (
  instrument: InstrumentId = 'acoustic_grand_piano',
  onProgress?: (loaded: number, total: number) => void
) => {
  // 极速模式：只预加载 5 个核心音（C4, E4, G4, C5 + 中间A4）
  // 覆盖基础练习需求，其他音符按需即时加载
  const essentialNotes = [60, 64, 67, 69, 72]; // C4, E4, G4, A4, C5
  
  const total = essentialNotes.length;
  let loaded = 0;
  
  // 全并行加载
  const promises = essentialNotes.map(async (midi) => {
    await loadInstrumentSample(midi, instrument);
    loaded++;
    if (onProgress) {
      onProgress(loaded, total);
    }
  });
  
  await Promise.all(promises);
  
  // 后台静默加载其他常用音符（不阻塞UI）
  const extendedNotes = [62, 65, 71, 74, 76, 79]; // D4, F4, B4, D5, E5, G5
  extendedNotes.forEach(midi => {
    loadInstrumentSample(midi, instrument).catch(() => {});
  });
};

// Preload function for switching instruments with progress callback
export const preloadInstrument = async (
  instrument: InstrumentId,
  onProgress?: (loaded: number, total: number) => void
) => {
  await preloadCommonNotes(instrument, onProgress);
};

interface ActiveNote {
  source: AudioScheduledSourceNode;
  gainNode: GainNode;
}

export const useAudioPlayer = ({ instantPreview = false } = {}) => {
  const activeNotes = useRef(new Set<ActiveNote>());
  const playback = useRef(0);
  const pendingCount = useRef(0);
  const mounted = useRef(true);
  const [isReady, setIsReady] = useState(() => typeof window !== 'undefined' && !!(window.AudioContext || (window as any).webkitAudioContext));
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const stopCurrentNote = useCallback(() => {
    playback.current += 1;
    pendingCount.current = 0;
    for (const { source, gainNode } of activeNotes.current) {
      try { source.stop(); } catch { /* An already-ended source is safe to discard. */ }
      source.disconnect();
      gainNode.disconnect();
    }
    activeNotes.current.clear();
    if (mounted.current) setIsLoading(false);
  }, []);

  // Resolves only after a voice has started. Stopped or superseded requests never start late.
  const playNote = useCallback(async (frequency: number, duration = 1.5, _type?: OscillatorType, instrument?: InstrumentId, layer = false): Promise<boolean> => {
    if (!Number.isFinite(frequency) || frequency <= 0 || !mounted.current) return false;
    if (!layer) stopCurrentNote();
    const session = playback.current;
    pendingCount.current += 1;
    if (!instantPreview) setIsLoading(true);
    setError(null);
    setNotice(null);
    let resumeTimer: ReturnType<typeof setTimeout> | undefined;
    let attempted: ActiveNote | null = null;
    try {
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume(),
          new Promise<never>((_, reject) => {
            resumeTimer = setTimeout(() => reject(new Error('Audio activation timed out')), 1200);
          }),
        ]);
      }
      if (session !== playback.current || !mounted.current) return false;
      if (ctx.state !== 'running') throw new Error('Audio is not running');
      setIsReady(true);
      audioActivated = true;
      const midi = Math.round(12 * Math.log2(frequency / 440) + 69);
      const selected = instrument ?? currentInstrument;
      const { buffer, rate } = instantPreview
        ? keyboardVoice(midi, selected)
        : { buffer: await loadInstrumentSample(midi, selected), rate: 1 };
      if (session !== playback.current || !mounted.current) return false;
      if (ctx.state !== 'running') throw new Error('Audio stopped while loading');
      const gainNode = ctx.createGain();
      const voice = buffer ? ctx.createBufferSource() : ctx.createOscillator();
      const length = Math.max(0.08, Math.min(duration, 15));
      if (buffer) {
        const sample = voice as AudioBufferSourceNode;
        sample.buffer = buffer;
        if (rate !== 1) sample.playbackRate.value = rate;
      } else {
        const oscillator = voice as OscillatorNode;
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
        setNotice('器乐音色暂未加载，已切换基础音。训练和计时照常进行。');
      }
      voice.connect(gainNode);
      gainNode.connect(ctx.destination);
      gainNode.gain.setValueAtTime(buffer ? 1 : 0.35, ctx.currentTime);
      gainNode.gain.setValueAtTime(buffer ? 1 : 0.35, ctx.currentTime + Math.max(0, length - 0.3));
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
      const note = { source: voice, gainNode };
      attempted = note;
      activeNotes.current.add(note);
      voice.onended = () => {
        activeNotes.current.delete(note);
        voice.disconnect();
        gainNode.disconnect();
      };
      voice.start(0);
      voice.stop(ctx.currentTime + length + 0.05);
      attempted = null;
      return true;
    } catch {
      if (attempted) {
        activeNotes.current.delete(attempted);
        try { attempted.source.stop(); } catch { /* A source may not have started. */ }
        attempted.source.disconnect();
        attempted.gainNode.disconnect();
      }
      if (mounted.current && session === playback.current) {
        setError('暂时无法播放声音，请检查静音设置，然后点击重新播放。');
        setIsReady(false);
      }
      return false;
    } finally {
      if (resumeTimer) clearTimeout(resumeTimer);
      if (mounted.current && session === playback.current) {
        pendingCount.current = Math.max(0, pendingCount.current - 1);
        setIsLoading(pendingCount.current > 0);
      }
    }
  }, [instantPreview, stopCurrentNote]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stopCurrentNote(); };
  }, [stopCurrentNote]);

  return { playNote, stopCurrentNote, isReady, isLoading, error, notice };
};
