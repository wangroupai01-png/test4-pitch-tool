import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  Headphones,
  Lock,
  Map,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Volume2,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { useManagedTimeouts } from '../hooks/useManagedTimeouts';
import { buildQuestions, CHALLENGE_DAYS } from '../features/challenge30/content';
import {
  getCompletedCount,
  getDayProgress,
  getUnlockedDay,
  getWeekSummary,
  resolveSelectedDay,
  TASK_ORDER,
} from '../features/challenge30/progress';
import { useChallengeProgress } from '../features/challenge30/useChallengeProgress';
import { readChallengeProgress } from '../features/challenge30/useChallengeProgress';
import { exportChallenge, mergeChallenge, parseChallengeBackup } from '../features/challenge30/transfer';
import type { ChallengeProgress } from '../features/challenge30/types';
import { recordTraining } from '../features/training/records';
import type { ChallengeTaskId, ListeningQuestion } from '../features/challenge30/types';
import { getMidiNoteName, getFrequency } from '../utils/musicTheory';
import { usePitchDetector } from '../hooks/usePitchDetector';

const taskMeta: Record<ChallengeTaskId, { label: string; duration: string; icon: typeof Headphones }> = {
  warmup: { label: '听觉热身', duration: '1 分钟', icon: Headphones },
  learn: { label: '今日新内容', duration: '2 分钟', icon: BookOpen },
  drill: { label: '专项练习', duration: '2 分钟', icon: Target },
  challenge: { label: '今日挑战', duration: '3 分钟', icon: Trophy },
  reward: { label: '领取奖励', duration: '完成', icon: Award },
};

interface QuizPanelProps {
  title: string;
  questions: ListeningQuestion[];
  onAnswer: (correct: boolean) => void;
  onComplete: (score: number) => void;
}

const QuizPanel = ({ title, questions, onAnswer, onComplete }: QuizPanelProps) => {
  const { playNote } = useAudioPlayer();
  const { schedule, clearAll } = useManagedTimeouts();
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const question = questions[index];

  useEffect(() => {
    setIndex(0);
    setSelected(null);
    setCorrectCount(0);
  }, [questions]);

  const playQuestion = () => {
    clearAll();
    question.audioMidis.forEach((midi, noteIndex) => {
      const delay = question.playTogether ? 0 : noteIndex * 650;
      schedule(
        () =>
          void playNote(
            getFrequency(midi),
            question.playTogether ? 1.3 : 0.8,
            undefined,
            undefined,
            question.playTogether && noteIndex > 0,
          ),
        delay,
      );
    });
  };

  const answer = (option: string) => {
    if (selected !== null) return;
    const correct = option === question.answer;
    setSelected(option);
    setCorrectCount((value) => value + (correct ? 1 : 0));
    onAnswer(correct);
  };

  const next = () => {
    const finalCorrect = correctCount;
    if (index === questions.length - 1) {
      onComplete(Math.round((finalCorrect / questions.length) * 100));
      return;
    }
    setIndex((value) => value + 1);
    setSelected(null);
  };

  if (!question) return null;
  return (
    <section className="rounded-2xl border border-[#e5def3] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-primary">{title}</p>
          <h2 className="mt-1 text-2xl font-black">听音选出正确答案</h2>
        </div>
        <span className="rounded-full border border-[#e5def3] bg-slate-100 px-3 py-1 text-sm font-black">
          {index + 1}/{questions.length}
        </span>
      </div>
      <button
        type="button"
        onClick={playQuestion}
        className="mx-auto mt-8 flex h-24 w-24 items-center justify-center rounded-full border border-[#e5def3] bg-primary text-white shadow-sm transition-transform active:translate-x-1 active:translate-y-1 active:shadow-none"
        aria-label="播放题目声音"
      >
        <Volume2 className="h-11 w-11" />
      </button>
      <p className="mt-3 text-center text-sm font-bold text-slate-500">可以反复试听，再作答</p>
      <div className="mt-7 grid grid-cols-2 gap-3">
        {question.options.map((option) => {
          const answered = selected !== null;
          const isCorrect = option.value === question.answer;
          const isSelected = option.value === selected;
          const color =
            answered && isCorrect
              ? 'bg-secondary text-white'
              : answered && isSelected
                ? 'bg-red-100 text-red-700'
                : 'bg-white hover:bg-slate-50';
          return (
            <button
              key={option.value}
              type="button"
              disabled={answered}
              onClick={() => answer(option.value)}
              className={`rounded-xl border border-[#e5def3] p-4 text-lg font-black shadow-sm transition-all disabled:opacity-100 ${color}`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {selected !== null && (
        <div
          className={`mt-5 rounded-xl border border-[#e5def3] p-4 font-bold ${selected === question.answer ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'}`}
        >
          {selected === question.answer
            ? '听对了。记住这个声音特征。'
            : `${question.feedback}，再听一次比较差异。`}
          <Button className="mt-4 w-full" onClick={next}>
            {index === questions.length - 1 ? '查看结果' : '下一题'}
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
      )}
    </section>
  );
};

interface SingingPanelProps {
  title: string;
  targets: number[];
  onAnswer: (correct: boolean) => void;
  onComplete: (score: number) => void;
}

const SingingPanel = ({ title, targets, onAnswer, onComplete }: SingingPanelProps) => {
  const { playNote } = useAudioPlayer();
  const { pitch, isListening, isStarting, error, startListening, stopListening } = usePitchDetector();
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const target = targets[index];

  useEffect(() => stopListening, [stopListening]);

  const checkPitch = () => {
    if (!pitch || result !== null) return;
    const deviation = Math.abs(pitch.midi + pitch.cents / 100 - target);
    const correct = deviation <= 0.5 && pitch.clarity >= 0.65;
    setResult(correct);
    setCorrectCount((value) => value + (correct ? 1 : 0));
    onAnswer(correct);
  };

  const next = () => {
    if (index === targets.length - 1) {
      stopListening();
      onComplete(Math.round((correctCount / targets.length) * 100));
      return;
    }
    setIndex((value) => value + 1);
    setResult(null);
  };

  return (
    <section className="rounded-2xl border border-[#e5def3] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-primary">{title}</p>
          <h2 className="mt-1 text-2xl font-black">听目标音，再唱出来</h2>
        </div>
        <span className="rounded-full border border-[#e5def3] bg-slate-100 px-3 py-1 text-sm font-black">
          {index + 1}/{targets.length}
        </span>
      </div>
      <button
        type="button"
        onClick={() => void playNote(getFrequency(target), 1.2)}
        className="mx-auto mt-7 flex h-20 w-20 items-center justify-center rounded-full border border-[#e5def3] bg-primary text-white shadow-sm"
        aria-label="播放目标音"
      >
        <Volume2 className="h-9 w-9" />
      </button>
      <p className="mt-3 text-center text-xl font-black">目标：{getMidiNoteName(target)}</p>
      {!isListening ? (
        <Button className="mt-6 w-full" disabled={isStarting} onClick={() => void startListening()}>
          {isStarting ? '正在请求麦克风…' : '打开麦克风开始唱'}
        </Button>
      ) : (
        <div className="mt-6 rounded-xl border border-[#e5def3] bg-slate-50 p-5 text-center">
          <p className="text-sm font-bold text-slate-500">当前检测</p>
          <p className="mt-1 text-3xl font-black">{pitch ? `${pitch.note}${pitch.octave}` : '等待声音…'}</p>
          <p className="mt-1 text-sm font-bold text-slate-500">
            {pitch ? `${pitch.cents > 0 ? '+' : ''}${pitch.cents} 音分` : '保持一个稳定长音'}
          </p>
          <Button className="mt-4 w-full" disabled={!pitch || result !== null} onClick={checkPitch}>
            检查我的音准
          </Button>
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-[#e5def3] bg-red-50 p-3 font-bold text-red-700"
        >
          {error}
        </p>
      )}
      {result !== null && (
        <div
          className={`mt-4 rounded-xl border border-[#e5def3] p-4 font-bold ${result ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'}`}
        >
          {result ? '唱准了，目标音已经稳定命中。' : '还差一点。先重听目标音，下一题继续。'}
          <Button className="mt-4 w-full" onClick={next}>
            {index === targets.length - 1 ? '查看结果' : '下一题'}
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
      )}
    </section>
  );
};

export const Challenge30 = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { scope, progress, finishTask, saveAnswer, updateProgress, storageError } = useChallengeProgress();
  const claiming = useRef(false);
  const [backupPreview, setBackupPreview] = useState<ChallengeProgress | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const { playNote } = useAudioPlayer();
  const { schedule, clearAll } = useManagedTimeouts();
  const unlockedDay = getUnlockedDay(progress);
  const dayParam = searchParams.get('day');
  const selectedDay = resolveSelectedDay(dayParam === null ? null : Number(dayParam), unlockedDay);
  const trainingDay = CHALLENGE_DAYS[selectedDay - 1];
  const dayProgress = getDayProgress(progress, selectedDay);
  const currentTask = TASK_ORDER.find((task) => !dayProgress.completedTasks.includes(task)) || 'reward';
  const [taskSelection, setTaskSelection] = useState<{ scope: string; day: number; task: ChallengeTaskId }>({
    scope,
    day: selectedDay,
    task: currentTask,
  });
  const activeTask =
    taskSelection.scope === scope && taskSelection.day === selectedDay ? taskSelection.task : currentTask;
  const setActiveTask = (task: ChallengeTaskId) => {
    setTaskSelection({ scope, day: selectedDay, task });
    setChallengeScore(null);
  };
  const [reportWeek, setReportWeek] = useState<number | null>(null);
  const [view, setView] = useState<'today' | 'map' | 'report'>('today');
  const [challengeScore, setChallengeScore] = useState<number | null>(null);
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const completedCount = getCompletedCount(progress);
  const drillQuestions = useMemo(() => buildQuestions(trainingDay, 3, 10), [trainingDay]);
  const challengeQuestions = useMemo(
    () => buildQuestions(trainingDay, 5, 30 + challengeAttempt),
    [trainingDay, challengeAttempt],
  );
  const drillSingTargets = useMemo(
    () =>
      Array.from(
        { length: 3 },
        (_, index) => trainingDay.notePool[(selectedDay + index) % trainingDay.notePool.length],
      ),
    [selectedDay, trainingDay],
  );
  const challengeSingTargets = useMemo(
    () =>
      Array.from(
        { length: 5 },
        (_, index) =>
          trainingDay.notePool[(selectedDay + challengeAttempt + index * 2) % trainingDay.notePool.length],
      ),
    [challengeAttempt, selectedDay, trainingDay],
  );

  useEffect(() => {
    if (!searchParams.has('day')) setSearchParams({ day: String(selectedDay) }, { replace: true });
  }, [searchParams, selectedDay, setSearchParams]);

  useEffect(() => {
    setChallengeScore(null);
    clearAll();
    setBackupPreview(null);
    setBackupMessage(null);
  }, [clearAll, selectedDay, scope]);

  const selectDay = (day: number) => {
    if (day > unlockedDay) return;
    setSearchParams({ day: String(day) });
    setView('today');
  };

  const playWarmup = () => {
    const notes = trainingDay.notePool.slice(0, 3);
    notes.forEach((note, index) => schedule(() => void playNote(getFrequency(note), 0.8), index * 850));
  };

  const completeAndAdvance = async (task: ChallengeTaskId) => {
    if (claiming.current) return;
    claiming.current = true;
    try {
      const saved = await finishTask(selectedDay, task);
      if (!saved) return;
      if (task === 'reward') {
        const finished = getDayProgress(readChallengeProgress(scope), selectedDay);
        if (finished.completedAt && finished.attempts > 0) {
          const recorded = recordTraining(scope, {
            lessonId: `challenge-30-${selectedDay}`,
            lessonName: `第 ${selectedDay} 天 · ${trainingDay.title}`,
            skillId: 'challenge-30',
            at: Date.parse(finished.completedAt),
            score: Math.round((finished.correct / finished.attempts) * 100),
            passed: true,
            correct: finished.correct,
            total: finished.attempts,
            wrong: [],
          });
          if (!recorded) setBackupMessage('挑战进度已保存，但训练手记写入失败，请检查浏览器存储空间。');
        }
      }
      const nextIndex = TASK_ORDER.indexOf(task) + 1;
      if (nextIndex < TASK_ORDER.length) setActiveTask(TASK_ORDER[nextIndex]);
    } finally {
      claiming.current = false;
    }
  };

  const downloadBackup = () => {
    const blob = new Blob([exportChallenge(progress)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `melody-challenge-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupMessage('备份已导出。文件只包含 30 天进度，不包含账号信息或录音。');
  };
  const importFile = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 500_000) throw new Error('文件过大，请选择小于 500 KB 的挑战备份。');
      setBackupPreview(parseChallengeBackup(await file.text()));
      setBackupMessage(null);
    } catch (error) {
      setBackupPreview(null);
      setBackupMessage(error instanceof Error ? error.message : '无法读取备份。');
    }
  };
  const progressPercent = Math.round((dayProgress.completedTasks.length / TASK_ORDER.length) * 100);
  const latestReportWeek = Math.max(1, Math.min(5, Math.ceil(Math.max(1, completedCount) / 7)));
  const report = getWeekSummary(progress, reportWeek ?? latestReportWeek);

  return (
    <div className="min-h-screen bg-[#f5f3fc] pb-12 text-dark">
      <header className="sticky top-0 z-40 border-b border-[#e5def3] bg-[#f5f3fc]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <Link
            to="/learn"
            className="rounded-xl border border-[#e5def3] bg-white p-2 shadow-sm"
            aria-label="返回学习中心"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-primary">30 天音感挑战</p>
            <h1 className="truncate text-lg font-black">
              第 {selectedDay} 天 · {trainingDay.title}
            </h1>
          </div>
          <div className="rounded-xl border border-[#e5def3] bg-white px-3 py-2 text-sm font-black shadow-sm">
            {completedCount}/30
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5def3] bg-white px-5 py-4 text-xs text-[#8d829f]">
          <span>
            {scope === 'guest' ? '访客记录 · 保存在本机' : '当前账号记录 · 保存在本机'} · 登录不会自动云同步
          </span>
          <Link to="/notebook" className="font-bold text-[#6845e6]">
            查看训练手记与错音本 →
          </Link>
        </div>
        {storageError && (
          <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-4 text-sm font-bold text-amber-900">
            {storageError}
          </p>
        )}
        {dayProgress.completedAt && view === 'today' && (
          <section className="mb-5 rounded-2xl border border-[#ddd3f3] bg-white p-6">
            <p className="text-xs font-bold text-[#6845e6]">
              {selectedDay === unlockedDay ? '今日任务已完成' : '这一天已完成'}
            </p>
            <h2 className="mt-2 text-xl font-black">
              {selectedDay === 30
                ? '30 天走完了，接下来巩固你的薄弱项'
                : `下一站 · 第 ${selectedDay + 1} 天 ${CHALLENGE_DAYS[selectedDay].title}`}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#827793]">
              {selectedDay === 30
                ? '收藏与每周记录会留在本机。挑一组还没听准的课程错题，继续练习。'
                : unlockedDay > selectedDay
                  ? '下一天已经开放，可以继续，也可以先订正课程里的错题。'
                  : '下一天将在自然日解锁。今天可以到错音本，订正一组课程里的错题。'}
            </p>
            <Link
              to="/notebook"
              className="mt-4 inline-flex rounded-xl bg-[#6845e6] px-4 py-2.5 text-sm font-bold text-white"
            >
              去错音本看薄弱项
            </Link>
          </section>
        )}

        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#e5def3] bg-white p-2 shadow-sm">
          {[
            { id: 'today', label: '今日训练', short: '今天', icon: Play },
            { id: 'map', label: '30天地图', short: '地图', icon: Map },
            { id: 'report', label: '成长报告', short: '报告', icon: Trophy },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              onClick={() => setView(item.id as typeof view)}
              className={`flex items-center justify-center gap-2 rounded-xl px-2 py-3 text-sm font-black ${view === item.id ? 'bg-dark text-white' : 'hover:bg-slate-100'}`}
            >
              <item.icon className="h-4 w-4" />
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          ))}
        </div>

        {view === 'today' && (
          <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
            <aside>
              <div className="flex items-center justify-between rounded-xl border border-[#e5def3] bg-white px-4 py-3 text-xs font-bold sm:hidden">
                <span>今天 · {trainingDay.title}</span>
                <span className="text-[#6845e6]">{progressPercent}%</span>
              </div>
              <section className="hidden overflow-hidden rounded-2xl border border-[#e5def3] bg-primary text-white shadow-sm sm:block">
                <div className="p-6">
                  <p className="text-sm font-black text-white/75">{trainingDay.chapter}</p>
                  <h2 className="mt-2 text-3xl font-black">{trainingDay.title}</h2>
                  <p className="mt-3 font-medium text-white/85">{trainingDay.goal}</p>
                  <div className="mt-5 flex items-center gap-2 text-sm font-bold">
                    <Clock3 className="h-4 w-4" />约 8 分钟
                  </div>
                </div>
                <div className="border-t border-[#e5def3] bg-white p-4 text-dark">
                  <div className="flex justify-between text-sm font-black">
                    <span>今日进度</span>
                    <span>{progressPercent}%</span>
                  </div>
                  <div className="mt-2 h-3 overflow-hidden rounded-full border border-[#e5def3] bg-slate-100">
                    <div
                      className="h-full bg-secondary transition-all"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              </section>
              <div className="mt-3 grid grid-cols-5 gap-1.5 sm:mt-5 sm:block sm:space-y-2">
                {TASK_ORDER.map((task, index) => {
                  const done = dayProgress.completedTasks.includes(task);
                  const available = index === 0 || dayProgress.completedTasks.includes(TASK_ORDER[index - 1]);
                  const MetaIcon = taskMeta[task].icon;
                  return (
                    <button
                      key={task}
                      type="button"
                      disabled={!available}
                      aria-label={`${taskMeta[task].label}，${done ? '已完成' : available ? '可开始' : '尚未解锁'}`}
                      onClick={() => setActiveTask(task)}
                      className={`flex w-full flex-col items-center gap-1.5 rounded-xl border border-[#e5def3] px-1 py-2 text-center transition-all sm:flex-row sm:gap-3 sm:p-3 sm:text-left ${activeTask === task ? 'bg-dark text-white shadow-sm' : done ? 'bg-green-50' : 'bg-white'} disabled:cursor-not-allowed disabled:opacity-45`}
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-md border border-[#e5def3] text-xs sm:h-9 sm:w-9 sm:rounded-lg ${done ? 'bg-secondary text-white' : 'bg-white text-dark'}`}
                      >
                        {done ? (
                          <Check className="h-4 w-4 sm:h-5 sm:w-5" />
                        ) : (
                          <>
                            <span aria-hidden="true" className="sm:hidden">
                              {index + 1}
                            </span>
                            <MetaIcon className="hidden h-5 w-5 sm:block" />
                          </>
                        )}
                      </span>
                      <span className="flex-1">
                        <span className="block text-[10px] font-bold sm:hidden">
                          {['热身', '新知', '练习', '挑战', '奖励'][index]}
                        </span>
                        <span className="hidden font-black sm:block">{taskMeta[task].label}</span>
                        <span
                          className={`hidden text-xs font-bold sm:block ${activeTask === task ? 'text-white/65' : 'text-slate-400'}`}
                        >
                          {taskMeta[task].duration}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div>
              {activeTask === 'warmup' && (
                <section className="rounded-2xl border border-[#e5def3] bg-white p-6 shadow-sm">
                  <Headphones className="h-10 w-10 text-primary" />
                  <h2 className="mt-4 text-3xl font-black">先唤醒耳朵</h2>
                  <p className="mt-3 font-medium text-slate-600">
                    连续听三个音，不用回答。注意它们的高低位置和移动方向。
                  </p>
                  <Button className="mt-8 w-full" onClick={playWarmup}>
                    <Volume2 className="h-5 w-5" />
                    播放热身音组
                  </Button>
                  <Button
                    variant="secondary"
                    className="mt-3 w-full"
                    onClick={() => completeAndAdvance('warmup')}
                  >
                    完成热身
                    <ChevronRight className="h-5 w-5" />
                  </Button>
                </section>
              )}

              {activeTask === 'learn' && (
                <section className="rounded-2xl border border-[#e5def3] bg-white p-6 shadow-sm">
                  <p className="text-sm font-black text-primary">今日新内容</p>
                  <h2 className="mt-2 text-3xl font-black">{trainingDay.title}</h2>
                  <p className="mt-5 text-lg font-medium leading-8 text-slate-700">{trainingDay.theory}</p>
                  <div className="mt-6 rounded-xl border border-[#e5def3] bg-amber-50 p-4">
                    <p className="font-black">听音提示</p>
                    <p className="mt-1 font-medium text-amber-900">{trainingDay.listeningTip}</p>
                  </div>
                  <div className="mt-6 grid grid-cols-2 gap-3">
                    {trainingDay.notePool.slice(0, 4).map((note) => (
                      <button
                        key={note}
                        type="button"
                        onClick={() => void playNote(getFrequency(note), 1)}
                        className="rounded-xl border border-[#e5def3] bg-white p-4 font-black shadow-sm"
                      >
                        <Volume2 className="mx-auto mb-2 h-5 w-5 text-primary" />
                        {getMidiNoteName(note)}
                      </button>
                    ))}
                  </div>
                  <Button className="mt-7 w-full" onClick={() => completeAndAdvance('learn')}>
                    理解了，开始练习
                    <ChevronRight className="h-5 w-5" />
                  </Button>
                </section>
              )}

              {activeTask === 'drill' && trainingDay.mode !== 'sing' && (
                <QuizPanel
                  key={`drill-${scope}-${selectedDay}`}
                  title="专项练习 · 3题"
                  questions={drillQuestions}
                  onAnswer={(correct) => saveAnswer(selectedDay, correct)}
                  onComplete={() => completeAndAdvance('drill')}
                />
              )}
              {activeTask === 'drill' && trainingDay.mode === 'sing' && (
                <SingingPanel
                  key={`sing-drill-${scope}-${selectedDay}`}
                  title="专项模唱 · 3题"
                  targets={drillSingTargets}
                  onAnswer={(correct) => saveAnswer(selectedDay, correct)}
                  onComplete={() => completeAndAdvance('drill')}
                />
              )}

              {activeTask === 'challenge' && challengeScore === null && trainingDay.mode !== 'sing' && (
                <QuizPanel
                  key={`challenge-${scope}-${selectedDay}-${challengeAttempt}`}
                  title="今日挑战 · 5题"
                  questions={challengeQuestions}
                  onAnswer={(correct) => saveAnswer(selectedDay, correct)}
                  onComplete={setChallengeScore}
                />
              )}
              {activeTask === 'challenge' && challengeScore === null && trainingDay.mode === 'sing' && (
                <SingingPanel
                  key={`sing-challenge-${scope}-${selectedDay}-${challengeAttempt}`}
                  title="今日模唱挑战 · 5题"
                  targets={challengeSingTargets}
                  onAnswer={(correct) => saveAnswer(selectedDay, correct)}
                  onComplete={setChallengeScore}
                />
              )}
              {activeTask === 'challenge' && challengeScore !== null && (
                <section
                  className={`rounded-2xl border border-[#e5def3] p-6 shadow-sm ${challengeScore >= 60 ? 'bg-green-50' : 'bg-amber-50'}`}
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#e5def3] bg-white">
                    {challengeScore >= 60 ? (
                      <CheckCircle2 className="h-9 w-9 text-secondary" />
                    ) : (
                      <RotateCcw className="h-9 w-9 text-accent" />
                    )}
                  </div>
                  <h2 className="mt-5 text-3xl font-black">
                    {challengeScore >= 60 ? '今日挑战通过' : '再听一轮会更稳'}
                  </h2>
                  <p className="mt-2 text-lg font-bold">正确率 {challengeScore}%</p>
                  {challengeScore >= 60 ? (
                    <Button className="mt-7 w-full" onClick={() => completeAndAdvance('challenge')}>
                      去领取奖励
                      <ChevronRight className="h-5 w-5" />
                    </Button>
                  ) : (
                    <Button
                      className="mt-7 w-full"
                      onClick={() => {
                        setChallengeScore(null);
                        setChallengeAttempt((value) => value + 1);
                      }}
                    >
                      重新挑战
                    </Button>
                  )}
                </section>
              )}

              {activeTask === 'reward' && (
                <section className="overflow-hidden rounded-2xl border border-[#e5def3] bg-dark text-white shadow-sm">
                  <div className="p-7 text-center">
                    <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-3xl border-3 border-white bg-primary text-5xl font-black shadow-[6px_6px_0_#fff]">
                      {trainingDay.reward.symbol}
                    </div>
                    <p className="mt-7 text-sm font-black text-accent">{trainingDay.reward.rarity}收藏</p>
                    <h2 className="mt-2 text-3xl font-black">{trainingDay.reward.name}</h2>
                    <p className="mt-3 text-white/70">{trainingDay.reward.description}</p>
                  </div>
                  <div className="border-t-3 border-white/30 bg-white p-5 text-dark">
                    {dayProgress.completedAt ? (
                      <div className="text-center">
                        <CheckCircle2 className="mx-auto h-9 w-9 text-secondary" />
                        <p className="mt-2 font-black">第 {selectedDay} 天已完成</p>
                        {selectedDay < 30 &&
                          (unlockedDay > selectedDay ? (
                            <Button className="mt-4 w-full" onClick={() => selectDay(selectedDay + 1)}>
                              进入第 {selectedDay + 1} 天
                            </Button>
                          ) : (
                            <div className="mt-4 rounded-xl border border-[#e5def3] bg-amber-50 p-4">
                              <p className="font-black">第 {selectedDay + 1} 天明日解锁</p>
                              <p className="mt-1 text-sm font-medium text-amber-900">
                                明天回来，用约 8 分钟继续。
                              </p>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <Button className="w-full" onClick={() => completeAndAdvance('reward')}>
                        <Sparkles className="h-5 w-5" />
                        收下奖励并完成今天
                      </Button>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {view === 'map' && (
          <section className="mt-6">
            <div className="rounded-2xl border border-[#e5def3] bg-white p-6 shadow-sm">
              <h2 className="text-3xl font-black">30 天训练地图</h2>
              <p className="mt-2 font-medium text-slate-600">每天约 8 分钟，完成当天才会打开下一天。</p>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {CHALLENGE_DAYS.map((item) => {
                const itemProgress = getDayProgress(progress, item.day);
                const locked = item.day > unlockedDay;
                const complete = Boolean(itemProgress.completedAt);
                return (
                  <button
                    key={item.day}
                    type="button"
                    disabled={locked}
                    onClick={() => selectDay(item.day)}
                    className={`min-h-36 rounded-2xl border border-[#e5def3] p-4 text-left shadow-sm transition-all ${complete ? 'bg-secondary text-white' : locked ? 'bg-slate-200 text-slate-400' : item.day === unlockedDay ? 'bg-primary text-white' : 'bg-white'}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black">DAY {item.day}</span>
                      {complete ? (
                        <Check className="h-5 w-5" />
                      ) : locked ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </div>
                    <p className="mt-5 font-black leading-tight">{item.title}</p>
                    <p className="mt-2 text-xs font-bold opacity-70">{item.chapter.split(' · ')[0]}</p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {view === 'report' && (
          <section className="mt-6 grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-[#e5def3] bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-black text-primary">第 {report.week} 周</p>
                <select
                  aria-label="选择报告周次"
                  value={report.week}
                  onChange={(event) => setReportWeek(Number(event.target.value))}
                  className="rounded-lg border border-[#e5def3] bg-white px-2 py-1 text-sm font-bold"
                >
                  {Array.from({ length: latestReportWeek }, (_, index) => index + 1).map((week) => (
                    <option key={week} value={week}>
                      第 {week} 周
                    </option>
                  ))}
                </select>
              </div>
              <h2 className="mt-2 text-3xl font-black">成长报告</h2>
              {report.completed === 0 ? (
                <p className="mt-5 font-medium text-slate-600">
                  完成训练后，这里会显示真实正确率和完成天数。
                </p>
              ) : (
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#e5def3] bg-slate-50 p-4">
                    <p className="text-3xl font-black">
                      {report.completed}/{report.end - report.start + 1}
                    </p>
                    <p className="text-sm font-bold text-slate-500">完成天数</p>
                  </div>
                  <div className="rounded-xl border border-[#e5def3] bg-slate-50 p-4">
                    <p className="text-3xl font-black">
                      {report.accuracy === null ? '—' : `${report.accuracy}%`}
                    </p>
                    <p className="text-sm font-bold text-slate-500">真实正确率</p>
                  </div>
                  <div className="col-span-2 rounded-xl border border-[#e5def3] bg-green-50 p-4">
                    <p className="font-black">本周已完成 {report.attempts} 次听音判断</p>
                    <p className="mt-1 text-sm font-medium text-green-900">继续完成训练，报告会自动更新。</p>
                  </div>
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-[#e5def3] bg-white p-6 shadow-sm">
              <h3 className="text-xl font-black">我的收藏</h3>
              <p className="mt-1 text-sm font-medium text-slate-500">每完成一天，获得一张训练收藏。</p>
              <div className="mt-5 grid grid-cols-4 gap-3">
                {progress.rewards.length ? (
                  progress.rewards.map((dayNumber) => {
                    const reward = CHALLENGE_DAYS[dayNumber - 1].reward;
                    return (
                      <div
                        key={dayNumber}
                        title={reward.name}
                        className="flex aspect-square items-center justify-center rounded-xl border border-[#e5def3] bg-primary text-2xl font-black text-white shadow-sm"
                      >
                        {reward.symbol}
                      </div>
                    );
                  })
                ) : (
                  <p className="col-span-4 rounded-xl border-2 border-dashed border-slate-300 p-5 text-center font-medium text-slate-500">
                    完成第 1 天后获得第一张收藏
                  </p>
                )}
              </div>
            </div>
          </section>
        )}
        <section className="mt-7 rounded-2xl border border-[#e5def3] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold">带着进度换一台设备</h2>
              <p className="mt-1 text-xs leading-6 text-[#91869f]">
                手动导出文件，在另一台设备导入。只合并挑战进度，云端课程、XP 和训练手记不会随文件迁移。
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={downloadBackup}
                className="rounded-lg border border-[#dcd2ed] px-3 py-2 text-xs font-bold text-[#6845e6]"
              >
                导出进度
              </button>
              <label className="cursor-pointer rounded-lg bg-[#f1edfb] px-3 py-2 text-xs font-bold text-[#6845e6]">
                导入备份
                <input
                  aria-label="选择挑战备份文件"
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(event) => {
                    void importFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
          {backupPreview && (
            <div className="mt-4 rounded-xl bg-[#f7f4fd] p-4 text-sm">
              <p className="font-bold">
                导入预览 · 文件内已完成 {getCompletedCount(backupPreview)} 天，收藏{' '}
                {backupPreview.rewards.length} 张
              </p>
              <p className="mt-2 text-xs leading-6 text-[#91869f]">
                将合并到{scope === 'guest' ? '本机访客' : '当前账号的本机'}
                记录。保留已完成任务与收藏；重叠日期采用作答次数更多的一份完整统计，不叠加，以免重复计算。不会替你生成训练历史。
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className="rounded-lg bg-[#6845e6] px-3 py-2 text-xs font-bold text-white"
                  onClick={async () => {
                    const ok = await updateProgress((current) => mergeChallenge(current, backupPreview));
                    if (ok) {
                      setBackupPreview(null);
                      setBackupMessage('已合并到本机。已保留完成任务与收藏，作答统计已按预览规则合并。');
                    }
                  }}
                >
                  确认合并到本机
                </button>
                <button
                  type="button"
                  className="px-3 py-2 text-xs font-bold text-[#827793]"
                  onClick={() => setBackupPreview(null)}
                >
                  取消
                </button>
              </div>
            </div>
          )}
          {backupMessage && (
            <p role="status" className="mt-3 text-xs leading-6 text-[#827793]">
              {backupMessage}
            </p>
          )}
          <p className="mt-3 text-[11px] leading-5 text-[#a69ab2]">
            清除浏览器数据会删除本机进度。旧版未分账号的记录保留在访客档案中。
          </p>
        </section>
      </main>
    </div>
  );
};
