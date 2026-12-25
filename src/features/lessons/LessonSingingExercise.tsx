import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Mic, Play, RotateCcw, Volume2 } from 'lucide-react';
import { PitchVisualizer } from '../../components/game/PitchVisualizer';
import { usePitchDetector } from '../../hooks/usePitchDetector';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { getFrequency, getMidiNoteName } from '../../utils/musicTheory';
import { diagnoseSingingSamples } from './content';
import type { AdaptedQuestion, SingingDiagnostic } from './content';

type Phase = 'idle' | 'permission' | 'demo' | 'countdown' | 'recording' | 'feedback';
interface Props {
  question: AdaptedQuestion;
  onComplete: (passed: boolean) => void;
}
const primary =
  'inline-flex items-center justify-center gap-2 rounded-2xl bg-[#6845e6] px-5 py-3.5 font-bold text-white transition hover:bg-[#5738cc] disabled:opacity-45';
const secondary =
  'inline-flex items-center justify-center gap-2 rounded-2xl border border-[#e6e2f2] bg-white px-5 py-3.5 font-bold text-[#201e39] hover:bg-[#f5f3fc]';

export const LessonSingingExercise = ({ question, onComplete }: Props) => {
  const { pitch, isListening, startListening, stopListening, error } = usePitchDetector();
  const { playNote, stopCurrentNote } = useAudioPlayer();
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [targetIndex, setTargetIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [reports, setReports] = useState<(SingingDiagnostic | null)[]>(() =>
    question.singingTargets.map(() => null),
  );
  const generation = useRef(0);
  const submitted = useRef(false);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const waiters = useRef(new Set<() => void>());
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const pitchRef = useRef(pitch);
  pitchRef.current = pitch;
  const targets = question.singingTargets;
  const tolerance = question.tolerance ?? 50;
  const target = targets[Math.min(targetIndex, targets.length - 1)];
  const passed = reports.length > 0 && reports.every((report) => report?.passed);
  const durationPerNote = Math.max(800, question.duration || (targets.length > 1 ? 1400 : 2000));

  const cancel = useCallback(() => {
    generation.current += 1;
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current.clear();
    waiters.current.forEach((resolve) => resolve());
    waiters.current.clear();
    if (interval.current) clearInterval(interval.current);
    interval.current = null;
    stopListening();
    stopCurrentNote?.();
  }, [stopListening, stopCurrentNote]);
  useEffect(() => cancel, [cancel]);

  const wait = (delay: number, session: number) =>
    new Promise<boolean>((resolve) => {
      const aborted = () => resolve(false);
      waiters.current.add(aborted);
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        waiters.current.delete(aborted);
        resolve(generation.current === session);
      }, delay);
      timers.current.add(timer);
    });
  const playDemo = async (indexes: number[], session: number) => {
    const notes = indexes.map((index) => targets[index]);
    const demonstration =
      question.type === 'sing_interval' &&
      question.startMidi !== undefined &&
      indexes.length === targets.length
        ? [question.startMidi, ...notes]
        : notes;
    for (const midi of demonstration) {
      if (generation.current !== session) return false;
      const started = await playNote(getFrequency(midi), 0.8);
      if (generation.current !== session) return false;
      if (started === false) throw new Error('示范音暂时无法播放，请重试。本题未计分。');
      if (!(await wait(1000, session))) return false;
    }
    return true;
  };
  const listenDemo = async (indexes = targets.map((_, index) => index)) => {
    cancel();
    const session = generation.current;
    setMessage(null);
    setPhase('demo');
    try {
      await playDemo(indexes, session);
    } catch (caught) {
      if (generation.current === session)
        setMessage(caught instanceof Error ? caught.message : '示范音暂时无法播放，请重试。');
    } finally {
      if (generation.current === session) setPhase(reports.some(Boolean) ? 'feedback' : 'idle');
    }
  };
  const begin = async (indexes = targets.map((_, index) => index)) => {
    cancel();
    const session = generation.current;
    submitted.current = false;
    setMessage(null);
    setTargetIndex(indexes[0]);
    setProgress(0);
    setPhase('permission');
    let started = false;
    try {
      started = await startListening();
    } catch {
      /* Permission failures are also shown by the hook. */
    }
    if (generation.current !== session) {
      stopListening();
      return;
    }
    if (!started) {
      setPhase(reports.some(Boolean) ? 'feedback' : 'idle');
      setMessage('麦克风未能启动，请检查权限后重试。本题未计分。');
      return;
    }
    try {
      setPhase('demo');
      if (!(await playDemo(indexes, session))) return;
      if (!(await wait(300, session))) return;
      setPhase('countdown');
      for (const number of [3, 2, 1]) {
        setCountdown(number);
        if (!(await wait(1000, session))) return;
      }
      setPhase('recording');
      const collected: (number | null)[][] = indexes.map(() => []);
      const startedAt = Date.now();
      interval.current = setInterval(() => {
        if (generation.current !== session) return;
        const elapsed = Date.now() - startedAt;
        const index = Math.min(indexes.length - 1, Math.floor(elapsed / durationPerNote));
        setTargetIndex(indexes[index]);
        setProgress(Math.min(100, (elapsed / (durationPerNote * indexes.length)) * 100));
        const detected = pitchRef.current;
        collected[index].push(detected ? detected.midi + detected.cents / 100 : null);
        if (elapsed >= durationPerNote * indexes.length) {
          if (interval.current) clearInterval(interval.current);
          interval.current = null;
          stopListening();
          setReports((previous) => {
            const result = [...previous];
            indexes.forEach((original, idx) => {
              result[original] = diagnoseSingingSamples(collected[idx], targets[original], tolerance);
            });
            return result;
          });
          setPhase('feedback');
        }
      }, 50);
    } catch (caught) {
      if (generation.current === session) {
        stopListening();
        setPhase(reports.some(Boolean) ? 'feedback' : 'idle');
        setMessage(caught instanceof Error ? caught.message : '练习暂时无法开始，请重试。本题未计分。');
      }
    }
  };
  const busy = ['permission', 'demo', 'countdown', 'recording'].includes(phase);
  return (
    <section className="space-y-5 text-[#201e39]">
      <div className="overflow-hidden rounded-[24px] border border-[#e6e2f2] bg-white">
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <p className="text-xs font-bold tracking-widest text-[#817891]">当前目标</p>
            <p className="mt-1 text-2xl font-extrabold">{getMidiNoteName(target)}</p>
          </div>
          <span className="rounded-full bg-[#f2effc] px-3 py-1.5 text-sm font-bold text-[#6845e6]">
            第 {targetIndex + 1}/{targets.length} 个音
          </span>
        </div>
        <div className="relative h-56">
          <PitchVisualizer pitch={pitch} isListening={isListening} targetMidi={target} />
          {phase === 'recording' && (
            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20">
              <div className="h-full bg-[#a68cff]" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      </div>
      <div className="rounded-[24px] border border-[#e6e2f2] bg-white p-5 sm:p-7">
        <h2 className="text-xl font-extrabold">
          {targets.length > 1 ? '跟着音高走，逐音唱稳' : '听清目标，再稳稳唱出来'}
        </h2>
        {targets.length > 1 && (
          <p className="mt-3 break-words font-bold text-[#6845e6]">
            {targets.map(getMidiNoteName).join(' → ')}
          </p>
        )}
        <p className="mt-3 text-sm leading-6 text-[#777088]">
          本题标准为目标音上下 {tolerance} 音分。每音录入 {(durationPerNote / 1000).toFixed(1)} 秒，至少 60%
          的时间命中；静音也计入。
        </p>
        {(message || (error && !busy)) && (
          <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900">
            {message || error}
          </p>
        )}
        {phase === 'idle' && (
          <div className="mt-6 flex flex-wrap gap-3">
            <button className={secondary} onClick={() => void listenDemo()}>
              <Play size={17} />
              听示范
            </button>
            <button className={primary} onClick={() => void begin()}>
              <Mic size={17} />
              开始跟唱
            </button>
          </div>
        )}
        {busy && (
          <div className="mt-5 flex items-center justify-between gap-3">
            <p role="status" className="font-bold text-[#6845e6]">
              {phase === 'permission'
                ? '正在等待麦克风权限…'
                : phase === 'demo'
                  ? '正在播放示范…'
                  : phase === 'countdown'
                    ? `准备跟唱 ${countdown}`
                    : '正在录入，请保持音高稳定'}
            </p>
            <button
              className="text-sm font-bold text-[#777088]"
              onClick={() => {
                cancel();
                setPhase(reports.some(Boolean) ? 'feedback' : 'idle');
              }}
            >
              取消
            </button>
          </div>
        )}
        {phase === 'feedback' && (
          <div className="mt-5">
            <p className="font-extrabold">{passed ? '每个音都已达标' : '看看哪个音还需要调整'}</p>
            <div className="mt-4 space-y-3">
              {reports.map(
                (report, index) =>
                  report && (
                    <div key={index} className="rounded-2xl border border-[#eeeaf5] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="flex items-center gap-2 font-bold">
                          {report.passed ? (
                            <Check size={17} className="text-emerald-600" />
                          ) : report.status === 'high' ? (
                            <ArrowDown size={17} />
                          ) : (
                            <ArrowUp size={17} />
                          )}
                          {index + 1}. {getMidiNoteName(report.target)}
                        </p>
                        <span className="text-sm font-bold text-[#6845e6]">
                          命中 {Math.round(report.hitRate * 100)}%
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-[#777088]">
                        {report.status === 'silence'
                          ? '发声不足，先检查麦克风，再靠近一些轻声唱。'
                          : report.status === 'high'
                            ? `整体偏高约 ${report.medianCents} 音分，试着稍微降低。`
                            : report.status === 'low'
                              ? `整体偏低约 ${Math.abs(report.medianCents ?? 0)} 音分，试着稍微抬高。`
                              : report.status === 'unstable'
                                ? '音高或发声时长还不够稳定，放慢呼吸再试一次。'
                                : `音高稳定，偏差中位数 ${report.medianCents ?? 0} 音分。`}{' '}
                        有效发声 {Math.round(report.voicedRate * 100)}%。
                      </p>
                      <div className="mt-3 flex flex-wrap gap-4 text-sm font-bold text-[#6845e6]">
                        <button
                          className="flex items-center gap-1.5"
                          onClick={() => void listenDemo([index])}
                        >
                          <Volume2 size={15} />
                          重听这个音
                        </button>
                        {!report.passed && (
                          <button className="flex items-center gap-1.5" onClick={() => void begin([index])}>
                            <RotateCcw size={15} />
                            单独练第 {index + 1} 个音
                          </button>
                        )}
                      </div>
                    </div>
                  ),
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <button className={secondary} onClick={() => void begin()}>
                整题重练
              </button>
              <button
                className={primary}
                onClick={() => {
                  if (!submitted.current) {
                    submitted.current = true;
                    onComplete(passed);
                  }
                }}
              >
                继续
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
