import { withSaveDeadline } from '../utils/withSaveDeadline';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Headphones,
  ListChecks,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { FeedbackCard } from '../components/game/FeedbackCard';
import { TheorySection } from '../components/game/TheorySection';
import { useUserStore } from '../store/useUserStore';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { getFrequency } from '../utils/musicTheory';
import {
  CHORD_CHARACTERISTICS,
  INTERVAL_MNEMONICS,
  NOTE_TIPS,
  getNoteComparisonTip,
} from '../utils/feedbackData';
import { recordQuestionStat, updateReviewSchedule } from '../utils/reviewService';
import { checkAndUnlockAchievements, updateStreak } from '../utils/achievementChecker';
import { showLevelUpToast } from '../components/game/LevelUpToast';
import { settleLesson } from '../services/settlementService';
import type { LessonSettlement } from '../services/settlementService';
import { adaptLesson, questionAudioSteps } from '../features/lessons/content';
import type { AdaptedLesson, AdaptedQuestion } from '../features/lessons/content';
import { enrichLesson } from '../features/lessons/enrich';
import { LessonSingingExercise } from '../features/lessons/LessonSingingExercise';
import { getPublicLesson, nextLessonId } from '../features/catalog';
import { recordTraining, mistakeIndices } from '../features/training/records';

interface Feedback {
  userAnswer: string;
  correctAnswer: string;
  tip?: string;
  mnemonic?: string;
  characteristic?: string;
}
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
const primary =
  'inline-flex items-center justify-center gap-2 rounded-2xl bg-[#6845e6] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#5738cc] disabled:opacity-45';
const secondary =
  'inline-flex items-center justify-center gap-2 rounded-2xl border border-[#e5e0f0] bg-white px-5 py-3.5 text-sm font-bold text-[#766b89] hover:bg-[#f7f5fd] disabled:opacity-45';

export const LessonPage = () => {
  const { lessonId } = useParams<{ lessonId: string }>();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const mistakesOnly = search.get('mistakes') === '1';
  const reviewMode = search.get('mode') === 'review';
  const fromPlan = search.get('plan') === '1';
  const { user } = useUserStore();
  const scope = user?.id ?? 'guest';
  const { playNote, stopCurrentNote } = useAudioPlayer();
  const [lesson, setLesson] = useState<AdaptedLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [emptyReview, setEmptyReview] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [gameState, setGameState] = useState<'loading' | 'theory' | 'playing' | 'result'>('loading');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isCorrect, setIsCorrect] = useState(false);
  const [heard, setHeard] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState('');
  const [localSaved, setLocalSaved] = useState(true);
  const [settlement, setSettlement] = useState<LessonSettlement | null>(null);
  const answered = useRef(false);
  const completed = useRef(false);
  const saving = useRef(false);
  const lifecycle = useRef(0);
  const audioEpoch = useRef(0);
  const pendingWaiters = useRef(new Set<() => void>());
  const wrong = useRef<number[]>([]);
  const roundStarted = useRef(Date.now());
  const pendingResult = useRef<{ score: number; stars: number } | null>(null);
  const cancelAudio = useCallback(() => {
    audioEpoch.current += 1;
    pendingWaiters.current.forEach((cancel) => cancel());
    pendingWaiters.current.clear();
    stopCurrentNote?.();
  }, [stopCurrentNote]);
  const wait = (milliseconds: number, epoch: number) =>
    new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        pendingWaiters.current.delete(cancel);
        resolve(audioEpoch.current === epoch);
      }, milliseconds);
      const cancel = () => {
        clearTimeout(timer);
        resolve(false);
      };
      pendingWaiters.current.add(cancel);
    });

  useEffect(() => {
    const generation = ++lifecycle.current;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    cancelAudio();
    setLoading(true);
    setLesson(null);
    setLoadError(null);
    setNotFound(false);
    setEmptyReview(false);
    setGameState('loading');
    setQuestionIndex(0);
    setCorrectCount(0);
    setSelected(null);
    setFeedback(null);
    setHeard(false);
    setStartedAt(null);
    setTimeLeft(null);
    setPlaying(false);
    setAudioError('');
    setSaveStatus('idle');
    setSaveError('');
    setSettlement(null);
    setLocalSaved(true);
    answered.current = false;
    completed.current = false;
    saving.current = false;
    pendingResult.current = null;
    wrong.current = [];
    roundStarted.current = Date.now();
    void (async () => {
      try {
        const raw = await getPublicLesson(lessonId || '', controller.signal);
        if (generation !== lifecycle.current) return;
        if (!raw) {
          setNotFound(true);
          return;
        }
        const adapted = adaptLesson(enrichLesson(raw));
        if (mistakesOnly) {
          const indexes = new Set(mistakeIndices(scope, raw.id));
          adapted.content.questions = adapted.content.questions.filter((question) =>
            indexes.has(question.sourceIndex ?? -1),
          );
          if (!adapted.content.questions.length) {
            setEmptyReview(true);
            setLesson(adapted);
            return;
          }
        }
        setLesson(adapted);
        setGameState(!mistakesOnly && !reviewMode && adapted.content.theory ? 'theory' : 'playing');
      } catch (caught) {
        if (generation === lifecycle.current)
          setLoadError(caught instanceof Error ? caught.message : '课程暂时无法加载，请稍后重试。');
      } finally {
        clearTimeout(timeout);
        if (generation === lifecycle.current) setLoading(false);
      }
    })();
    return () => {
      lifecycle.current += 1;
      controller.abort();
      clearTimeout(timeout);
      cancelAudio();
    };
  }, [attempt, cancelAudio, lessonId, mistakesOnly, reviewMode, scope]);

  const question = lesson?.content.questions[questionIndex];
  const totalQuestions = lesson?.content.questions.length || 1;
  const score = Math.round((correctCount / totalQuestions) * 100);
  const passed = score >= (lesson?.content.passThreshold ?? 0.7) * 100;
  const starsFor = (value: number) =>
    value >= 90 ? 3 : value >= 70 ? 2 : value >= (lesson?.content.passThreshold ?? 0.7) * 100 ? 1 : 0;
  const saveResult = async () => {
    if (!lesson || !user || mistakesOnly || !pendingResult.current || saving.current) return;
    const generation = lifecycle.current;
    saving.current = true;
    setSaveStatus('saving');
    setSaveError('');
    try {
      const result = await withSaveDeadline(
        settleLesson(lesson.id, pendingResult.current.score, pendingResult.current.stars),
      );
      if (generation !== lifecycle.current) return;
      if (!result || typeof result.passed !== 'boolean') throw new Error('未收到有效的保存结果，请重试。');
      setSettlement(result);
      setSaveStatus('saved');
      window.dispatchEvent(new Event('mc:xp-updated'));
      if (result.levelUp && result.currentLevel) showLevelUpToast(result.currentLevel);
      if (result.passed) {
        void updateStreak(user.id).catch(() => {});
        void checkAndUnlockAchievements(user.id).catch(() => {});
      }
      void updateReviewSchedule(user.id, lesson.id, pendingResult.current.score).catch(() => {});
    } catch (caught) {
      if (generation === lifecycle.current) {
        setSaveStatus('error');
        setSaveError(caught instanceof Error ? caught.message : '进度未能保存，请重试。');
      }
    } finally {
      if (generation === lifecycle.current) saving.current = false;
    }
  };
  const complete = (count: number) => {
    if (!lesson || completed.current) return;
    completed.current = true;
    cancelAudio();
    setPlaying(false);
    setCorrectCount(count);
    setGameState('result');
    const finalScore = Math.round((count / lesson.content.questions.length) * 100);
    const finalPassed = finalScore >= lesson.content.passThreshold * 100;
    setLocalSaved(
      recordTraining(scope, {
        lessonId: lesson.id,
        lessonName: lesson.name,
        skillId: lesson.skill_id,
        at: Date.now(),
        score: finalScore,
        passed: finalPassed,
        correct: count,
        total: lesson.content.questions.length,
        wrong: wrong.current,
        review: mistakesOnly,
        minutes: Math.max(0, Date.now() - roundStarted.current) / 60000,
      }),
    );
    pendingResult.current = { score: finalScore, stars: starsFor(finalScore) };
    if (user && !mistakesOnly) void saveResult();
  };
  const next = (count: number) => {
    cancelAudio();
    setPlaying(false);
    if (questionIndex >= totalQuestions - 1) {
      complete(count);
      return;
    }
    answered.current = false;
    setQuestionIndex((index) => index + 1);
    setSelected(null);
    setFeedback(null);
    setHeard(false);
    setStartedAt(null);
    setTimeLeft(null);
    setAudioError('');
  };
  const logAnswer = useCallback(
    (current: AdaptedQuestion, correct: boolean) => {
      if (!user || mistakesOnly) return;
      let type: 'note' | 'interval' | 'chord';
      let target: string;
      if (current.type === 'identify' && current.targetMidi !== undefined) {
        type = 'note';
        target = String(current.targetMidi);
      } else if (current.type.includes('interval')) {
        type = 'interval';
        target = current.correctValue;
      } else if (current.type.includes('chord')) {
        type = 'chord';
        target = current.correctValue;
      } else return;
      void recordQuestionStat(user.id, type, target, correct).catch(() => {});
    },
    [mistakesOnly, user],
  );
  useEffect(() => {
    const seconds = lesson?.content.timeLimit;
    if (
      !seconds ||
      startedAt === null ||
      !question ||
      gameState !== 'playing' ||
      feedback ||
      lesson?.lesson_type === 'sing'
    )
      return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((startedAt + seconds * 1000 - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining === 0 && !answered.current) {
        answered.current = true;
        cancelAudio();
        setPlaying(false);
        setIsCorrect(false);
        wrong.current.push(question.sourceIndex ?? questionIndex);
        setFeedback({
          userAnswer: '作答超时',
          correctAnswer:
            question.choices.find((choice) => choice.value === question.correctValue)?.label ||
            question.correctValue,
          tip: '这题的时间到了。听听正确答案，再继续下一题。',
        });
        logAnswer(question, false);
      }
    };
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [
    cancelAudio,
    feedback,
    gameState,
    lesson?.content.timeLimit,
    lesson?.lesson_type,
    logAnswer,
    question,
    questionIndex,
    startedAt,
  ]);

  const playQuestion = async (choice?: string) => {
    if (!question) return;
    cancelAudio();
    const epoch = audioEpoch.current;
    setPlaying(true);
    setAudioError('');
    try {
      const steps = questionAudioSteps(question, choice);
      if (!steps.length || steps.some((step) => !step.length))
        throw new Error('这段音频暂时无法播放，请重试。');
      for (let index = 0; index < steps.length; index += 1) {
        if (epoch !== audioEpoch.current) return;
        const results = await Promise.all(
          steps[index].map((midi, voice) =>
            playNote(
              getFrequency(midi),
              steps[index].length > 1 ? 1.2 : 0.7,
              undefined,
              undefined,
              voice > 0,
            ),
          ),
        );
        if (epoch !== audioEpoch.current) return;
        if (results.some((result) => result === false))
          throw new Error('没有成功播放，请重试或检查声音设置。');
        if (!feedback && index === 0) setStartedAt((current) => current ?? Date.now());
        if (!(await wait(steps[index].length > 1 ? 1250 : 750, epoch))) return;
      }
      if (!feedback) setHeard(true);
    } catch (caught) {
      if (epoch === audioEpoch.current) {
        if (!feedback && !heard) {
          setStartedAt(null);
          setTimeLeft(null);
        }
        setAudioError(caught instanceof Error ? caught.message : '音频未能播放，请重试。');
      }
    } finally {
      if (epoch === audioEpoch.current) setPlaying(false);
    }
  };
  const selectAnswer = (value: string) => {
    if (!question || answered.current || !heard || playing) return;
    answered.current = true;
    cancelAudio();
    setPlaying(false);
    const correct = value === question.correctValue;
    setSelected(value);
    setIsCorrect(correct);
    const count = correctCount + (correct ? 1 : 0);
    setCorrectCount(count);
    if (!correct) wrong.current.push(question.sourceIndex ?? questionIndex);
    logAnswer(question, correct);
    const details: Feedback = {
      userAnswer: question.choices.find((choice) => choice.value === value)?.label || value,
      correctAnswer:
        question.choices.find((choice) => choice.value === question.correctValue)?.label ||
        question.correctValue,
    };
    if (!correct && question.type === 'identify') {
      details.tip = getNoteComparisonTip(Number(value), question.targetMidi!);
      details.mnemonic = NOTE_TIPS[question.targetMidi!];
    } else if (!correct && question.type.includes('interval'))
      details.mnemonic = INTERVAL_MNEMONICS[question.correctValue];
    else if (!correct && question.type.includes('chord'))
      details.characteristic = CHORD_CHARACTERISTICS[question.chordType || ''];
    setFeedback(details);
  };
  const retry = () => {
    cancelAudio();
    setAttempt((value) => value + 1);
  };
  const resultNext =
    !mistakesOnly &&
    !reviewMode &&
    !fromPlan &&
    (!user ? passed && nextLessonId(lesson?.id || '') : settlement?.passed && settlement.nextLessonId);
  const extraNext =
    !mistakesOnly &&
    !reviewMode &&
    (user ? settlement?.passed && settlement.nextLessonId : passed && nextLessonId(lesson?.id || ''));
  const returnPath = mistakesOnly ? '/notebook' : reviewMode ? '/review' : '/learn';
  const primaryPath = resultNext ? `/lesson/${resultNext}` : returnPath;
  const primaryLabel = mistakesOnly
    ? '回到错音本'
    : reviewMode
      ? '回到复习队列'
      : fromPlan
        ? '查看今日计划'
        : resultNext
          ? '继续下一课'
          : '返回学习中心';

  if (loading)
    return (
      <main
        role="status"
        className="flex min-h-[65vh] items-center justify-center bg-[#f7f5fc] text-[#817891]"
      >
        正在准备练习…
      </main>
    );
  if (emptyReview)
    return (
      <main className="mx-auto max-w-lg px-5 py-16 text-center text-[#201e39]">
        <Check className="mx-auto text-emerald-600" size={38} />
        <h1 className="mt-5 text-2xl font-extrabold">这节课暂时没有待订正题</h1>
        <p className="mt-3 text-[#817891]">可以回到错音本，继续复习其他内容。</p>
        <button className={`${primary} mt-7`} onClick={() => navigate('/notebook')}>
          回到错音本
        </button>
      </main>
    );
  if (loadError || notFound || !lesson)
    return (
      <main className="mx-auto max-w-lg px-5 py-16 text-center text-[#201e39]">
        <BookOpen className="mx-auto text-[#6845e6]" size={36} />
        <h1 className="mt-5 text-2xl font-extrabold">{notFound ? '课程未找到' : '课程暂时无法加载'}</h1>
        <p role={loadError ? 'alert' : undefined} className="mt-3 text-[#817891]">
          {loadError || '请返回学习中心选择其他课程。'}
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {!notFound && (
            <button className={primary} onClick={retry}>
              重新加载
            </button>
          )}
          <button className={secondary} onClick={() => navigate('/learn')}>
            返回学习中心
          </button>
        </div>
      </main>
    );
  if (gameState === 'theory' && lesson.content.theory)
    return (
      <TheorySection
        theory={lesson.content.theory}
        lessonName={lesson.name}
        onComplete={() => {
          roundStarted.current = Date.now();
          setGameState('playing');
        }}
      />
    );
  return (
    <div className="min-h-screen bg-[#f7f5fc] text-[#201e39]">
      <header className="border-b border-[#e9e4f3] bg-white/95">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 py-4 sm:px-6">
          <button
            aria-label="返回课程目录"
            className="rounded-xl p-2 text-[#817891] hover:bg-[#f3effb]"
            onClick={() => {
              cancelAudio();
              navigate(
                mistakesOnly ? '/notebook' : reviewMode ? '/review' : `/learn/skill/${lesson.skill_id}`,
              );
            }}
          >
            <ArrowLeft size={21} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{lesson.name}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eeeaf6]">
              <div
                className="h-full rounded-full bg-[#6845e6] transition-all"
                style={{ width: `${gameState === 'result' ? 100 : (questionIndex / totalQuestions) * 100}%` }}
              />
            </div>
          </div>
          <span className="text-xs font-semibold text-[#8c839c]">
            {mistakesOnly ? '错题订正' : reviewMode ? '整课复习' : `${questionIndex + 1} / ${totalQuestions}`}
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl px-4 py-7 sm:px-6 sm:py-9">
        {gameState === 'playing' && question && (
          <section key={`${questionIndex}-${attempt}`}>
            {lesson.lesson_type === 'sing' ? (
              <LessonSingingExercise
                question={question}
                onComplete={(correct) => {
                  if (answered.current) return;
                  answered.current = true;
                  if (!correct) wrong.current.push(question.sourceIndex ?? questionIndex);
                  const count = correctCount + (correct ? 1 : 0);
                  setCorrectCount(count);
                  next(count);
                }}
              />
            ) : (
              <>
                <section className="rounded-[28px] border border-[#e9e3f4] bg-white p-6 text-center shadow-[0_8px_40px_#29164d04] sm:p-9">
                  <div className="mb-4 flex items-center justify-center gap-2 text-xs font-bold tracking-widest text-[#9384ac]">
                    <Headphones size={15} />
                    先听，再判断
                  </div>
                  <h1 className="text-2xl font-extrabold sm:text-3xl">
                    {question.type.includes('interval')
                      ? '这两个音相隔多远？'
                      : question.type.includes('chord')
                        ? '听听和弦的色彩'
                        : question.type === 'melody'
                          ? '记住刚刚的旋律'
                          : '认出这个音'}
                  </h1>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#8c839c]">
                    {question.type.includes('interval')
                      ? '留意两个音之间的距离，再选择对应音程。'
                      : question.type.includes('chord')
                        ? '听整体的明暗与紧张感，也可以再听一次。'
                        : question.type === 'melody'
                          ? '留意音高的行进方向与每一步距离。'
                          : '先完整听一遍，找到你熟悉的音高。'}
                  </p>
                  <button
                    type="button"
                    aria-label={playing ? '正在播放题目' : heard ? '重听题目' : '播放题目'}
                    disabled={playing}
                    onClick={() => void playQuestion()}
                    className="mx-auto mt-7 flex h-24 w-24 items-center justify-center rounded-full bg-[#6845e6] text-white shadow-[0_8px_22px_#6845e62b] transition hover:scale-[1.04] disabled:scale-100 disabled:opacity-60"
                  >
                    <Volume2 size={33} />
                  </button>
                  <p role="status" className="mt-4 text-xs font-semibold text-[#8c839c]">
                    {playing
                      ? '正在播放，请听完整段'
                      : heard
                        ? '已播放，可以选择答案或重听'
                        : '点击播放后解锁选项'}
                  </p>
                  {lesson.content.timeLimit && (
                    <p role="timer" className="mt-3 text-sm font-bold text-[#6845e6]">
                      {startedAt === null
                        ? `播放成功后开始 ${lesson.content.timeLimit} 秒计时`
                        : `剩余 ${timeLeft ?? lesson.content.timeLimit} 秒`}
                    </p>
                  )}
                </section>
                {audioError && (
                  <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                    {audioError}
                  </p>
                )}
                <div className="mt-5 grid grid-cols-2 gap-3">
                  {question.choices.map((choice, index) => (
                    <button
                      key={choice.value}
                      disabled={!!feedback || !heard || playing}
                      onClick={() => selectAnswer(choice.value)}
                      className={`flex min-h-[76px] items-center gap-3 rounded-2xl border p-4 text-left text-sm font-bold transition disabled:cursor-default ${feedback && choice.value === question.correctValue ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : feedback && choice.value === selected ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-[#e7e1f1] bg-white text-[#51475f] enabled:hover:border-[#b6a0ef] enabled:hover:bg-[#f0eaff]'} ${!heard ? 'opacity-45' : ''}`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#f3f0fa] text-xs text-[#a293b5]"
                      >
                        {index + 1}
                      </span>
                      <span className="min-w-0 break-words">{choice.label}</span>
                    </button>
                  ))}
                </div>
                {feedback && (
                  <div className="mt-5">
                    <FeedbackCard
                      isCorrect={isCorrect}
                      {...feedback}
                      playbackBusy={playing}
                      onPlayCorrect={() => playQuestion()}
                      onPlayUser={
                        !isCorrect &&
                        selected &&
                        questionAudioSteps(question, selected).every((step) => step.length > 0) &&
                        questionAudioSteps(question, selected).length > 0
                          ? () => playQuestion(selected)
                          : undefined
                      }
                    />
                    <div className="mt-5 flex justify-end">
                      <button className={primary} onClick={() => next(correctCount)}>
                        {questionIndex === totalQuestions - 1 ? '查看结果' : '下一题'}
                        <ArrowRight size={17} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}
        {gameState === 'result' && (
          <section className="mx-auto max-w-xl rounded-[28px] border border-[#e9e3f4] bg-white p-7 sm:p-9">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eee8ff] text-[#6845e6]">
              <ListChecks size={23} />
            </div>
            <p className="text-xs font-bold tracking-widest text-[#9384ac]">
              {mistakesOnly ? '本轮订正已结束' : '本轮练习已结束'}
            </p>
            <h1 className="mt-3 text-3xl font-extrabold">
              {mistakesOnly
                ? wrong.current.length === 0
                  ? '本轮错音已订正'
                  : '还有错音需要巩固'
                : passed
                  ? '练习通过'
                  : '再试一次'}
            </h1>
            <div className="my-7 flex items-end gap-3">
              <span className="text-6xl font-extrabold text-[#6845e6]">{score}</span>
              <span className="pb-1 text-sm text-[#9384ac]">
                分 · {correctCount}/{totalQuestions} 题正确
              </span>
            </div>
            <p className="mb-5 text-sm text-[#817891]">
              本课通过标准 {Math.round(lesson.content.passThreshold * 100)}% · 本轮 {wrong.current.length}{' '}
              题需巩固。
              {wrong.current.length ? '可以先订正错音，再整课复练。' : '可以继续下一课，或稍后回来巩固。'}
            </p>
            {(!user || mistakesOnly) && (
              <p
                role="status"
                className={`mb-5 rounded-2xl p-4 text-sm leading-6 ${localSaved ? 'bg-[#f3effc] text-[#766b89]' : 'bg-amber-50 text-amber-900'}`}
              >
                {localSaved
                  ? mistakesOnly
                    ? '订正结果已保存在本机。这次练习不会改变课程通关和经验值。'
                    : '成绩和错音已保存在这个浏览器。'
                  : '浏览器未能保存本次记录。你仍可继续练习，请检查存储设置。'}
              </p>
            )}
            {user && !mistakesOnly && saveStatus === 'saving' && (
              <p role="status" className="mb-5 text-sm text-[#9384ac]">
                正在同步课程进度…
              </p>
            )}
            {user && !mistakesOnly && saveStatus === 'saved' && (
              <p role="status" className="mb-5 rounded-2xl bg-[#f3effc] p-4 text-sm font-bold text-[#6845e6]">
                {settlement?.firstCompletion && settlement.passed
                  ? `进度已同步 · +${lesson.xp_reward} XP`
                  : '本轮练习已同步，继续巩固就好'}
              </p>
            )}
            {user && !mistakesOnly && saveStatus === 'error' && (
              <div role="alert" className="mb-5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-bold">进度尚未同步</p>
                <p className="mt-2 leading-6">{saveError}</p>
                <button className={`${secondary} mt-3`} onClick={() => void saveResult()}>
                  重试保存
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <button className={primary} onClick={() => navigate(primaryPath)}>
                {primaryLabel}
                <ArrowRight size={17} />
              </button>
              {fromPlan && extraNext && (
                <button className={secondary} onClick={() => navigate(`/lesson/${extraNext}`)}>
                  继续下一课
                </button>
              )}
              <button className={secondary} onClick={retry} disabled={saveStatus === 'saving'}>
                <RotateCcw size={16} />
                再练一次
              </button>
            </div>
            <div className="mt-6 flex flex-wrap gap-5 text-sm font-bold text-[#9384ac]">
              {wrong.current.length > 0 && !mistakesOnly && (
                <button onClick={() => navigate(`/lesson/${lesson.id}?mistakes=1`)}>只练本轮错音</button>
              )}
              <button onClick={() => navigate('/notebook')}>打开错音本</button>
              <button onClick={() => navigate('/learn')}>返回学习中心</button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
