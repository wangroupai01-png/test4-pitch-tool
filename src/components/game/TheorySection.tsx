import { useState, useCallback, useEffect, useRef } from 'react';
import {
  BookOpen,
  Lightbulb,
  ArrowRight,
  Play,
  X,
  Headphones,
  CheckCircle2,
  Clock3,
  RotateCcw,
} from 'lucide-react';
import { useManagedTimeouts } from '../../hooks/useManagedTimeouts';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { getFrequency, getMidiNoteName } from '../../utils/musicTheory';
import { useNavigate } from 'react-router-dom';

export interface AudioExample {
  label: string;
  midi: number;
  secondMidi?: number;
  chordType?: string;
}
export interface GuidedPractice {
  prompt: string;
  example: AudioExample;
  choices: string[];
  answer: string;
  explanation: string;
}
export interface TheoryContent {
  title: string;
  content: string;
  audioExamples?: AudioExample[];
  keyPoints?: string[];
  estimatedTime?: number;
  guidedPractice?: GuidedPractice[];
  compact?: boolean;
  details?: string;
}
interface TheorySectionProps {
  theory: TheoryContent;
  onComplete: () => void;
  lessonName: string;
}
const CHORDS: Record<string, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
};
const emphasize = (text: string) =>
  text.split(/\*\*(.*?)\*\*/g).map((part, index) =>
    index % 2 ? (
      <strong key={index} className="font-semibold text-[#201e39]">
        {part}
      </strong>
    ) : (
      part
    ),
  );

export const TheorySection = ({ theory, onComplete, lessonName }: TheorySectionProps) => {
  const navigate = useNavigate();
  const { schedule, clearAll } = useManagedTimeouts();
  const { playNote, stopCurrentNote, error: playerError } = useAudioPlayer();
  const session = useRef(0);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [guidedIndex, setGuidedIndex] = useState(0);
  const [heard, setHeard] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const guided = theory.guidedPractice || [];
  const current = guided[guidedIndex];
  const readyForQuiz = guidedIndex >= guided.length;
  const compact = theory.compact === true;

  const cancel = useCallback(() => {
    session.current += 1;
    clearAll();
    stopCurrentNote();
  }, [clearAll, stopCurrentNote]);
  useEffect(() => cancel, [cancel]);

  const playExample = useCallback(
    async (example: AudioExample, index: number, onStarted?: () => void) => {
      cancel();
      const active = session.current;
      setAudioError(null);
      setPlayingIndex(index);
      const failed = () => {
        if (active !== session.current) return;
        setPlayingIndex(null);
        setAudioError('声音未能开始播放，请再试一次。示范未计入练习进度。');
      };
      try {
        const intervals = example.chordType ? CHORDS[example.chordType] : [0];
        if (!intervals) {
          failed();
          return;
        }
        const started = await playNote(getFrequency(example.midi + intervals[0]), 1.25);
        if (active !== session.current) return;
        if (!started) {
          failed();
          return;
        }
        if (intervals.length > 1) {
          const layers = await Promise.all(
            intervals
              .slice(1)
              .map((offset) =>
                playNote(getFrequency(example.midi + offset), 1.25, undefined, undefined, true),
              ),
          );
          if (active !== session.current) return;
          if (layers.some((value) => !value)) {
            stopCurrentNote();
            failed();
            return;
          }
        }
        if (example.secondMidi !== undefined) {
          schedule(() => {
            void (async () => {
              if (active !== session.current) return;
              const nextStarted = await playNote(getFrequency(example.secondMidi!), 1);
              if (active !== session.current) return;
              if (!nextStarted) {
                failed();
                return;
              }
              onStarted?.();
              schedule(() => {
                if (active === session.current) setPlayingIndex(null);
              }, 1050);
            })().catch(failed);
          }, 1350);
        } else {
          onStarted?.();
          schedule(() => {
            if (active === session.current) setPlayingIndex(null);
          }, 1350);
        }
      } catch {
        failed();
      }
    },
    [cancel, playNote, schedule, stopCurrentNote],
  );

  const leave = () => {
    cancel();
    onComplete();
  };
  const nextGuided = () => {
    cancel();
    setPlayingIndex(null);
    setGuidedIndex((value) => value + 1);
    setHeard(false);
    setSelected(null);
    setAudioError(null);
  };

  return (
    <div className="min-h-screen bg-[#f7f5ff] text-[#201e39]">
      <header className="sticky top-0 z-30 border-b border-[#e8e3f5] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <button
              aria-label="返回课程"
              className="rounded-xl p-2 text-[#77718c] hover:bg-[#f3efff] focus-visible:ring-2 focus-visible:ring-[#6845e6]"
              onClick={() => {
                cancel();
                navigate(-1);
              }}
            >
              <X className="h-5 w-5" />
            </button>
            <span className="rounded-xl bg-[#eee8ff] p-2.5 text-[#6845e6]">
              <BookOpen className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-[#8c82a9]">课前讲解</p>
              <p className="mt-0.5 text-sm font-semibold">{lessonName}</p>
            </div>
          </div>
          {theory.estimatedTime && (
            <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#f5f2fc] px-3 py-2 text-xs text-[#77718c]">
              <Clock3 className="h-3.5 w-3.5" />约 {Math.max(1, Math.ceil(theory.estimatedTime / 60))} 分钟
            </span>
          )}
        </div>
      </header>
      <main className={`mx-auto px-5 ${compact ? 'max-w-2xl py-5' : 'max-w-5xl py-9 md:py-12'}`}>
        <div className={compact ? 'mb-4' : 'mb-8 max-w-2xl'}>
          {!compact && (
            <p className="mb-3 text-xs font-semibold tracking-widest text-[#6845e6]">先听懂，再独立判断</p>
          )}
          <h1
            className={
              compact
                ? 'text-2xl font-semibold tracking-tight'
                : 'text-3xl font-semibold leading-tight tracking-tight md:text-4xl'
            }
          >
            {theory.title}
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#827990]">
            {compact ? theory.content : '读一读关键方法，听示范作对比，再把判断交给自己的耳朵。'}
          </p>
        </div>
        <div className={compact ? '' : 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]'}>
          <div className="space-y-5">
            {!compact && (
              <section className="rounded-3xl border border-[#ebe6f6] bg-white px-6 py-5 shadow-[0_6px_30px_rgba(42,28,83,0.035)] md:px-8">
                {theory.content
                  .replace(/\\n/g, '\n')
                  .split('\n')
                  .map((line, index) => {
                    const text = line.trim();
                    if (!text) return <div key={index} className="h-2" />;
                    if (text.startsWith('### ') || text.startsWith('## '))
                      return (
                        <h2 key={index} className="mb-3 mt-5 text-base font-semibold text-[#201e39]">
                          {emphasize(text.replace(/^#{2,3} /, ''))}
                        </h2>
                      );
                    if (text.startsWith('- '))
                      return (
                        <p key={index} className="my-2 flex gap-2.5 text-sm leading-7 text-[#746d85]">
                          <span className="mt-3 h-1 w-1 shrink-0 rounded-full bg-[#a691ef]" />
                          <span>{emphasize(text.slice(2))}</span>
                        </p>
                      );
                    return (
                      <p key={index} className="my-3 text-sm leading-7 text-[#746d85]">
                        {emphasize(text)}
                      </p>
                    );
                  })}
              </section>
            )}
            {!!theory.audioExamples?.length && (
              <section
                className={`rounded-3xl border border-[#ebe6f6] bg-white ${compact ? 'p-4' : 'p-6 md:p-8'}`}
              >
                {!compact && (
                  <>
                    <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
                      <Headphones className="h-4 w-4 text-[#6845e6]" />
                      听示范，比较变化
                    </h2>
                    <p className="mb-5 text-xs leading-6 text-[#8a819a]">
                      先听一遍，再切换另一个示范。需要时可以反复比较。
                    </p>
                  </>
                )}
                {compact && (
                  <svg
                    viewBox="0 0 220 106"
                    className="mx-auto mb-3 h-20 w-56"
                    role="img"
                    aria-label="两根黑键左边是C，右边相邻的白键是D"
                  >
                    <text x="110" y="11" textAnchor="middle" fill="#9b90ac" fontSize="9">
                      先找到这一组两根黑键
                    </text>
                    <rect x="20" y="18" width="60" height="82" rx="7" fill="#eee8ff" stroke="#d7c9f7" />
                    <rect x="80" y="18" width="60" height="82" rx="7" fill="#f7f4fe" stroke="#ddd4ee" />
                    <rect x="140" y="18" width="60" height="82" rx="7" fill="white" stroke="#e8e2f1" />
                    <rect x="68" y="18" width="23" height="44" rx="4" fill="#201e39" />
                    <rect x="128" y="18" width="23" height="44" rx="4" fill="#201e39" />
                    <text x="50" y="85" textAnchor="middle" fill="#6845e6" fontSize="14" fontWeight="600">
                      C4
                    </text>
                    <text x="110" y="85" textAnchor="middle" fill="#6845e6" fontSize="14" fontWeight="600">
                      D4
                    </text>
                    <text x="170" y="85" textAnchor="middle" fill="#b3a9c0" fontSize="12">
                      E
                    </text>
                  </svg>
                )}
                <div className="grid grid-cols-2 gap-3">
                  {theory.audioExamples.map((example, index) => (
                    <button
                      key={index}
                      onClick={() => void playExample(example, index)}
                      className={`flex items-center gap-3 rounded-2xl border ${compact ? 'p-3' : 'p-4'} text-left transition focus-visible:ring-2 focus-visible:ring-[#6845e6] ${playingIndex === index ? 'border-[#bfaaf8] bg-[#f4efff]' : 'border-[#ede8f7] bg-[#fbfaff] hover:border-[#c5b4f4]'}`}
                    >
                      <span className={`rounded-full bg-white text-[#6845e6] ${compact ? 'p-2' : 'p-2.5'}`}>
                        {playingIndex === index ? (
                          <Headphones className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span
                          className={`block font-medium ${compact ? 'whitespace-nowrap text-[13px]' : 'text-sm'}`}
                        >
                          {example.label}
                        </span>
                        <span className="mt-1 block text-xs text-[#9b90ac]">
                          {playingIndex === index
                            ? '正在播放'
                            : compact
                              ? '点击试听'
                              : example.secondMidi !== undefined
                                ? `${getMidiNoteName(example.midi)} → ${getMidiNoteName(example.secondMidi)}`
                                : getMidiNoteName(example.midi)}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {(audioError || playerError) && (
              <p
                role="alert"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
              >
                {audioError || playerError}
              </p>
            )}
            {!!guided.length && (
              <section
                aria-label="示范练习"
                className={`rounded-3xl border border-[#d8ccf9] bg-white ${compact ? 'p-4' : 'p-6 md:p-8'}`}
              >
                <div className="mb-5 flex items-center justify-between">
                  <h2 className="text-base font-semibold">先听一次，再选答案</h2>
                  <span className="rounded-full bg-[#f1ebff] px-3 py-1 text-xs text-[#6845e6]">不计分</span>
                </div>
                {current ? (
                  <>
                    <p className="mb-2 text-xs text-[#9b90ac]">
                      示范练习 {guidedIndex + 1} / {guided.length}
                    </p>
                    <h3 className="mb-4 text-lg font-medium leading-7">{current.prompt}</h3>
                    <button
                      onClick={() =>
                        void playExample(current.example, 1000 + guidedIndex, () => setHeard(true))
                      }
                      className="mb-4 inline-flex items-center gap-2 rounded-xl border border-[#ded4f6] bg-[#f7f3ff] px-4 py-3 text-sm font-medium text-[#6845e6]"
                    >
                      <Play className="h-4 w-4" />
                      {heard ? '再听一次' : '播放这次示范'}
                    </button>
                    <div className="grid grid-cols-2 gap-3">
                      {current.choices.map((choice) => (
                        <button
                          key={choice}
                          disabled={!heard || selected !== null}
                          onClick={() => setSelected(choice)}
                          className={`rounded-xl border px-4 py-3 text-sm transition disabled:cursor-default ${selected === choice ? 'border-[#6845e6] bg-[#f1ebff] text-[#6845e6]' : 'border-[#e8e2f4] bg-white text-[#5c536e] enabled:hover:border-[#bba7ed] disabled:opacity-50'}`}
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                    {!heard && (
                      <p className="mt-3 text-xs text-[#9b90ac]">听过这次示范后，再选择你的判断。</p>
                    )}
                    {selected && (
                      <div role="status" className="mt-5 rounded-2xl bg-[#f7f4fe] p-4">
                        <p className="mb-2 text-sm font-semibold">
                          {selected === current.answer ? '判断正确' : `再比较一次，答案是${current.answer}`}
                        </p>
                        <p className="text-sm leading-7 text-[#746d85]">{current.explanation}</p>
                        <button
                          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#6845e6]"
                          onClick={nextGuided}
                        >
                          {guidedIndex + 1 < guided.length ? '下一道示范练习' : '结束示范，准备测验'}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-start gap-3 rounded-2xl bg-[#f7f4fe] p-4">
                    <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-[#6845e6]" />
                    <div>
                      <p className="font-medium">示范完成，现在独立试一试</p>
                      <p className="mt-2 text-sm leading-6 text-[#827990]">
                        测验会把两种声音混合出现，选项位置也会变化。先听声音，再作判断。
                      </p>
                    </div>
                  </div>
                )}
              </section>
            )}
            {theory.details && (
              <details className="rounded-2xl border border-[#e8e2f4] bg-white p-4 text-sm text-[#827990]">
                <summary className="cursor-pointer font-medium text-[#6f6388]">想了解更多？</summary>
                <p className="mt-3 leading-7">{theory.details}</p>
              </details>
            )}
            <button
              disabled={!readyForQuiz}
              onClick={leave}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6845e6] px-6 py-4 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(104,69,230,0.18)] transition hover:bg-[#5938ce] focus-visible:ring-4 focus-visible:ring-[#dfd5fb] disabled:cursor-default disabled:bg-[#cec4e8] disabled:shadow-none"
            >
              {readyForQuiz ? (guided.length ? '开始独立测验' : '开始练习') : '完成示范后，进入独立测验'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          {!compact && (
            <aside className="rounded-3xl border border-[#e8e0f6] bg-[#f0eafb] p-6 lg:sticky lg:top-28">
              <h2 className="mb-5 flex items-center gap-2 text-sm font-semibold">
                <Lightbulb className="h-4 w-4 text-[#6845e6]" />
                把这几件事记住
              </h2>
              <ol className="space-y-5">
                {(theory.keyPoints || ['先听示范，再作判断。', '不确定时可以重听。']).map((point, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-semibold text-[#8e75c5]">
                      {index + 1}
                    </span>
                    <p className="text-xs leading-6 text-[#7a6c91]">{point}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-6 border-t border-[#e0d5f1] pt-5">
                <p className="flex items-center gap-2 text-xs font-medium text-[#8d7aab]">
                  <RotateCcw className="h-3.5 w-3.5" />
                  示范可反复听
                </p>
                <p className="mt-2 text-xs leading-6 text-[#9a8bac]">先把方法练熟，再追求更快的反应。</p>
              </div>
            </aside>
          )}
        </div>
      </main>
    </div>
  );
};
