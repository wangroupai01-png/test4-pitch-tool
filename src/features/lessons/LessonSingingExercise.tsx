import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Play } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PitchVisualizer } from '../../components/game/PitchVisualizer';
import { usePitchDetector } from '../../hooks/usePitchDetector';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { getFrequency, getMidiNoteName } from '../../utils/musicTheory';
import { scoreSingingSamples } from './content';
import type { AdaptedQuestion } from './content';

type Phase = 'idle' | 'permission' | 'demo' | 'countdown' | 'recording' | 'feedback';
interface Props {
  question: AdaptedQuestion;
  onComplete: (passed: boolean) => void;
}

export const LessonSingingExercise = ({ question, onComplete }: Props) => {
  const { pitch, isListening, startListening, stopListening, error } = usePitchDetector();
  const { playNote, stopCurrentNote } = useAudioPlayer();
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [targetIndex, setTargetIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [passed, setPassed] = useState(false);
  const generation = useRef(0);
  const submitted = useRef(false);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const pitchRef = useRef(pitch);
  pitchRef.current = pitch;
  const targets = question.singingTargets;
  const target = targets[Math.min(targetIndex, targets.length - 1)];

  const cancel = useCallback(() => {
    generation.current += 1;
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current.clear();
    if (interval.current) clearInterval(interval.current);
    interval.current = null;
    stopListening();
    stopCurrentNote();
  }, [stopListening, stopCurrentNote]);
  useEffect(() => cancel, [cancel]);

  const later = (callback: () => void, delay: number, session: number) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      if (generation.current === session) callback();
    }, delay);
    timers.current.add(timer);
  };

  const playDemo = (session: number): number => {
    const demonstration =
      question.type === 'sing_interval' && question.startMidi !== undefined
        ? [question.startMidi, ...targets]
        : targets;
    demonstration.forEach((midi, index) =>
      later(
        () => {
          void playNote(getFrequency(midi), 0.8);
        },
        index * 1000,
        session,
      ),
    );
    return demonstration.length * 1000;
  };

  const listenDemo = () => {
    cancel();
    const session = generation.current;
    setMessage(null);
    setPhase('demo');
    const duration = playDemo(session);
    later(() => setPhase('idle'), duration, session);
  };

  const begin = async () => {
    cancel();
    const session = generation.current;
    submitted.current = false;
    setMessage(null);
    setTargetIndex(0);
    setProgress(0);
    setPhase('permission');
    let started = false;
    try {
      started = await startListening();
    } catch {
      /* Hook may also surface a browser error. */
    }
    if (generation.current !== session) {
      stopListening();
      return;
    }
    if (!started) {
      setPhase('idle');
      setMessage('麦克风未能启动，请检查浏览器权限后重试。本题未计分。');
      return;
    }
    setPhase('demo');
    const demoDuration = playDemo(session);
    later(
      () => {
        setPhase('countdown');
        setCountdown(3);
      },
      demoDuration + 300,
      session,
    );
    later(() => setCountdown(2), demoDuration + 1300, session);
    later(() => setCountdown(1), demoDuration + 2300, session);
    later(
      () => {
        setPhase('recording');
        const durationPerNote = Math.max(800, question.duration || (targets.length > 1 ? 1400 : 2000));
        const collected: (number | null)[][] = targets.map(() => []);
        const startedAt = Date.now();
        interval.current = setInterval(() => {
          if (generation.current !== session) return;
          const elapsed = Date.now() - startedAt;
          const index = Math.min(targets.length - 1, Math.floor(elapsed / durationPerNote));
          setTargetIndex(index);
          setProgress(Math.min(100, (elapsed / (durationPerNote * targets.length)) * 100));
          const detected = pitchRef.current;
          // Include quiet periods and out-of-tune samples in the denominator.
          collected[index].push(detected ? detected.midi + detected.cents / 100 : null);
          if (elapsed >= durationPerNote * targets.length) {
            if (interval.current) clearInterval(interval.current);
            interval.current = null;
            stopListening();
            const ratios = collected.map((samples, noteIndex) =>
              scoreSingingSamples(samples, targets[noteIndex], question.tolerance || 50),
            );
            setPassed(ratios.every((ratio) => ratio >= 0.6));
            setPhase('feedback');
          }
        }, 50);
      },
      demoDuration + 3300,
      session,
    );
  };

  return (
    <>
      <Card className="!p-0 relative overflow-hidden mb-6 h-64">
        <PitchVisualizer pitch={pitch} isListening={isListening} targetMidi={target} />
        <div className="absolute top-4 left-4 z-10 bg-white/95 p-3 rounded-xl border-2 border-dark">
          <p className="font-black">目标音：{getMidiNoteName(target)}</p>
          {targets.length > 1 && (
            <p className="text-sm font-bold">
              第 {targetIndex + 1}/{targets.length} 个音
            </p>
          )}
        </div>
        {phase === 'recording' && (
          <div className="absolute bottom-0 inset-x-0 h-2 bg-slate-200">
            <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
        )}
      </Card>
      <Card className="!p-6 text-center">
        <h2 className="text-2xl font-black mb-3">{targets.length > 1 ? '旋律跟唱' : '跟唱练习'}</h2>
        {targets.length > 1 && (
          <p className="font-bold mb-4 break-words">{targets.map(getMidiNoteName).join(' → ')}</p>
        )}
        {(message || (error && phase === 'idle')) && (
          <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-3 font-bold text-amber-900">
            {message || error}
          </p>
        )}
        {phase === 'idle' && (
          <>
            <p className="text-slate-600 mb-5">
              先听示范，倒计时结束后跟着目标音唱。每个音至少有六成时间保持在允许的音高范围内。
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Button variant="secondary" onClick={listenDemo}>
                <Play className="w-5 h-5" />
                听示范
              </Button>
              <Button onClick={() => void begin()}>
                <Mic className="w-5 h-5" />
                开始跟唱
              </Button>
            </div>
          </>
        )}
        {phase === 'permission' && (
          <p role="status" className="font-bold">
            正在等待麦克风权限…
          </p>
        )}
        {phase === 'demo' && (
          <p role="status" className="font-bold">
            正在播放示范…
          </p>
        )}
        {phase === 'countdown' && (
          <p role="status" className="text-4xl font-black">
            {countdown}
          </p>
        )}
        {phase === 'recording' && (
          <p role="status" className="font-black text-red-600">
            正在录音…请唱出目标音并保持稳定
          </p>
        )}
        {phase === 'feedback' && (
          <>
            <p className="text-xl font-black mb-4">
              {passed ? '非常棒！音准达标' : '本题音准还未达标，可以再唱一次'}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {!passed && (
                <Button variant="secondary" onClick={() => void begin()}>
                  再唱一次
                </Button>
              )}
              <Button
                onClick={() => {
                  if (!submitted.current) {
                    submitted.current = true;
                    onComplete(passed);
                  }
                }}
              >
                继续
              </Button>
            </div>
          </>
        )}
        {['permission', 'demo', 'countdown', 'recording'].includes(phase) && (
          <Button
            variant="ghost"
            className="mt-4 mx-auto"
            onClick={() => {
              cancel();
              setPhase('idle');
            }}
          >
            取消
          </Button>
        )}
      </Card>
    </>
  );
};
