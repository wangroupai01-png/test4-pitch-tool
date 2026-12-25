import { withSaveDeadline } from '../utils/withSaveDeadline';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, List, RotateCcw, Star, Volume2, X } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { FeedbackCard } from '../components/game/FeedbackCard';
import { TheorySection } from '../components/game/TheorySection';
import {
  LoginPrompt,
  incrementGuestCompletedLessons,
  markLoginPromptShown,
  shouldShowLoginPrompt,
} from '../components/auth/LoginPrompt';
import { supabase } from '../lib/supabase';
import { useUserStore } from '../store/useUserStore';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { useManagedTimeouts } from '../hooks/useManagedTimeouts';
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
import { clearLearnCache } from './Learn';
import { adaptLesson, CHORD_INTERVALS } from '../features/lessons/content';
import type { AdaptedLesson, AdaptedQuestion } from '../features/lessons/content';
import { LessonSingingExercise } from '../features/lessons/LessonSingingExercise';

interface Feedback {
  userAnswer: string;
  correctAnswer: string;
  tip?: string;
  mnemonic?: string;
  characteristic?: string;
}
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export const LessonPage = () => {
  const { lessonId } = useParams<{ lessonId: string }>();
  const navigate = useNavigate();
  const { user } = useUserStore();
  const { playNote } = useAudioPlayer();
  const { schedule, clearAll } = useManagedTimeouts();
  const [lesson, setLesson] = useState<AdaptedLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [gameState, setGameState] = useState<'loading' | 'theory' | 'playing' | 'result'>('loading');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isCorrect, setIsCorrect] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState('');
  const [settlement, setSettlement] = useState<LessonSettlement | null>(null);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [guestLessonCount, setGuestLessonCount] = useState(0);
  const answered = useRef(false);
  const completed = useRef(false);
  const saving = useRef(false);
  const lifecycle = useRef(0);
  const pendingResult = useRef<{ score: number; stars: number } | null>(null);

  useEffect(() => {
    const generation = ++lifecycle.current;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    clearAll();
    setLoading(true);
    setLesson(null);
    setLoadError(null);
    setNotFound(false);
    setGameState('loading');
    setQuestionIndex(0);
    setCorrectCount(0);
    setSelected(null);
    setFeedback(null);
    setTimeLeft(null);
    setSaveStatus('idle');
    setSaveError('');
    setSettlement(null);
    setShowLoginPrompt(false);
    answered.current = false;
    completed.current = false;
    saving.current = false;
    pendingResult.current = null;
    const load = async () => {
      try {
        const { data, error } = await supabase
          .from('lessons')
          .select('*')
          .eq('id', lessonId)
          .abortSignal(controller.signal)
          .maybeSingle();
        if (generation !== lifecycle.current) return;
        if (error) throw new Error('课程暂时无法加载，请检查网络后重试。');
        if (!data) {
          setNotFound(true);
          return;
        }
        const adapted = adaptLesson(data);
        setLesson(adapted);
        setGameState(adapted.content.theory ? 'theory' : 'playing');
      } catch (error) {
        if (generation === lifecycle.current)
          setLoadError(error instanceof Error ? error.message : '课程暂时无法加载，请稍后重试。');
      } finally {
        window.clearTimeout(timeout);
        if (generation === lifecycle.current) setLoading(false);
      }
    };
    void load();
    return () => {
      lifecycle.current += 1;
      controller.abort();
      window.clearTimeout(timeout);
      clearAll();
    };
  }, [attempt, clearAll, lessonId]);

  const question = lesson?.content.questions[questionIndex];
  const totalQuestions = lesson?.content.questions.length || 1;
  const score = Math.round((correctCount / totalQuestions) * 100);
  const passed = score >= (lesson?.content.passThreshold ?? 0.7) * 100;
  const starsFor = (value: number) =>
    value >= 90 ? 3 : value >= 70 ? 2 : value >= (lesson?.content.passThreshold ?? 0.7) * 100 ? 1 : 0;

  const saveResult = async () => {
    if (!lesson || !user || !pendingResult.current || saving.current) return;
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
      clearLearnCache();
      window.dispatchEvent(new Event('mc:xp-updated'));
      if (result.levelUp && result.currentLevel) showLevelUpToast(result.currentLevel);
      if (result.passed) {
        void updateStreak(user.id).catch(() => {});
        void checkAndUnlockAchievements(user.id).catch(() => {});
      }
      void updateReviewSchedule(user.id, lesson.id, pendingResult.current.score).catch(() => {});
    } catch (error) {
      if (generation === lifecycle.current) {
        setSaveStatus('error');
        setSaveError(error instanceof Error ? error.message : '进度未能保存，请重试。');
      }
    } finally {
      if (generation === lifecycle.current) saving.current = false;
    }
  };

  const complete = (finalCorrectCount: number) => {
    if (!lesson || completed.current) return;
    completed.current = true;
    clearAll();
    setCorrectCount(finalCorrectCount);
    setGameState('result');
    const finalScore = Math.round((finalCorrectCount / lesson.content.questions.length) * 100);
    pendingResult.current = { score: finalScore, stars: starsFor(finalScore) };
    if (user) {
      void saveResult();
      return;
    }
    if (finalScore >= lesson.content.passThreshold * 100) {
      setGuestLessonCount(incrementGuestCompletedLessons());
      if (shouldShowLoginPrompt())
        schedule(() => {
          setShowLoginPrompt(true);
          markLoginPromptShown();
        }, 2000);
    }
  };

  const next = (count: number) => {
    clearAll();
    if (questionIndex >= totalQuestions - 1) {
      complete(count);
      return;
    }
    answered.current = false;
    setQuestionIndex((index) => index + 1);
    setSelected(null);
    setFeedback(null);
    setTimeLeft(null);
  };

  const logAnswer = useCallback(
    (current: AdaptedQuestion, correct: boolean) => {
      if (!user) return;
      let type: 'note' | 'interval' | 'chord';
      let target: string;
      if (current.type === 'identify' && current.targetMidi !== undefined) {
        type = 'note';
        target = String(current.targetMidi);
      } else if (['interval', 'interval_identify'].includes(current.type)) {
        type = 'interval';
        target = current.correctValue;
      } else if (['chord', 'chord_identify'].includes(current.type)) {
        type = 'chord';
        target = current.correctValue;
      } else return;
      void recordQuestionStat(user.id, type, target, correct).catch(() => {});
    },
    [user],
  );

  // A deadline has one answer path, including visible feedback and a continuation.
  useEffect(() => {
    const seconds = lesson?.content.timeLimit;
    if (!seconds || !question || gameState !== 'playing' || feedback || lesson?.lesson_type === 'sing')
      return;
    const deadline = Date.now() + seconds * 1000;
    setTimeLeft(seconds);
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining === 0 && !answered.current) {
        answered.current = true;
        setIsCorrect(false);
        setFeedback({
          userAnswer: '作答超时',
          correctAnswer:
            question.choices.find((choice) => choice.value === question.correctValue)?.label ||
            question.correctValue,
          tip: '时间已到。看清正确答案后继续下一题。',
        });
        logAnswer(question, false);
        clearInterval(timer);
      }
    }, 100);
    return () => clearInterval(timer);
  }, [feedback, gameState, lesson?.content.timeLimit, lesson?.lesson_type, logAnswer, question]);

  const playQuestion = useCallback(() => {
    if (!question) return;
    if (['interval', 'interval_identify'].includes(question.type)) {
      const base = question.baseMidi ?? question.rootMidi ?? 60;
      const interval =
        question.intervalSemitones ?? (typeof question.interval === 'number' ? question.interval : 0);
      void playNote(getFrequency(base));
      schedule(() => {
        void playNote(getFrequency(base + interval));
      }, 600);
    } else if (['chord', 'chord_identify'].includes(question.type)) {
      (CHORD_INTERVALS[question.chordType || ''] || []).forEach((interval, voice) => {
        void playNote(getFrequency((question.rootMidi ?? 60) + interval), 1.5, undefined, undefined, voice > 0);
      });
    } else if (question.type === 'melody') {
      question.notes?.forEach((midi, index) =>
        schedule(() => {
          void playNote(getFrequency(midi), 0.6);
        }, index * 500),
      );
    } else if (question.targetMidi !== undefined) void playNote(getFrequency(question.targetMidi));
  }, [playNote, question, schedule]);

  const selectAnswer = (value: string) => {
    if (!question || answered.current) return;
    answered.current = true;
    const correct = value === question.correctValue;
    setSelected(value);
    setIsCorrect(correct);
    const count = correctCount + (correct ? 1 : 0);
    setCorrectCount(count);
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
    if (question.type === 'identify') void playNote(getFrequency(Number(value)));
    if (correct) schedule(() => next(count), 1500);
  };

  const retry = () => {
    clearAll();
    setLesson((current) => (current ? adaptLesson(current) : current));
    setQuestionIndex(0);
    setCorrectCount(0);
    setSelected(null);
    setFeedback(null);
    setSettlement(null);
    setSaveStatus('idle');
    setTimeLeft(null);
    setGameState('playing');
    answered.current = false;
    completed.current = false;
    pendingResult.current = null;
  };

  if (loading)
    return (
      <div role="status" className="min-h-[60vh] flex items-center justify-center font-bold">
        正在加载课程…
      </div>
    );
  if (loadError || notFound || !lesson)
    return (
      <main className="min-h-[60vh] p-4 flex items-center justify-center">
        <Card className="!p-7 max-w-md text-center">
          <h1 className="text-xl font-black mb-3">{notFound ? '课程未找到' : '课程暂时无法加载'}</h1>
          <p role={loadError ? 'alert' : undefined} className="mb-5 text-slate-600">
            {loadError || '课程可能已下架，请返回学习中心选择其他课程。'}
          </p>
          <div className="flex gap-3 justify-center">
            {!notFound && <Button onClick={() => setAttempt((value) => value + 1)}>重新加载</Button>}
            <Button variant="secondary" onClick={() => navigate('/learn')}>
              返回学习中心
            </Button>
          </div>
        </Card>
      </main>
    );
  if (gameState === 'theory' && lesson.content.theory)
    return (
      <TheorySection
        theory={lesson.content.theory}
        lessonName={lesson.name}
        onComplete={() => setGameState('playing')}
      />
    );

  return (
    <div className="min-h-screen bg-light-bg pattern-grid-lg flex flex-col">
      <header className="p-4 flex items-center justify-between gap-3 bg-white border-b-3 border-dark">
        <Button
          variant="ghost"
          aria-label="返回课程目录"
          onClick={() => navigate(`/learn/skill/${lesson.skill_id}`)}
        >
          <X className="w-5 h-5" />
        </Button>
        <div className="flex-1 max-w-md">
          <div className="h-3 bg-slate-200 rounded-full border-2 border-dark overflow-hidden">
            <div
              className="h-full bg-primary"
              style={{
                width: `${gameState === 'result' ? 100 : ((questionIndex + (feedback ? 1 : 0)) / totalQuestions) * 100}%`,
              }}
            />
          </div>
        </div>
        {timeLeft !== null && gameState === 'playing' && (
          <span className={`font-black ${timeLeft <= 2 ? 'text-red-600' : ''}`}>⏱️ {timeLeft}s</span>
        )}
        <span className="font-black whitespace-nowrap">
          {questionIndex + 1}/{totalQuestions}
        </span>
      </header>
      <main className="flex-1 p-4 max-w-2xl mx-auto w-full">
        {gameState === 'playing' && question && (
          <section key={`${questionIndex}-${attempt}`}>
            {lesson.lesson_type === 'sing' ? (
              <LessonSingingExercise
                question={question}
                onComplete={(correct) => {
                  if (answered.current) return;
                  answered.current = true;
                  const count = correctCount + (correct ? 1 : 0);
                  setCorrectCount(count);
                  next(count);
                }}
              />
            ) : (
              <>
                <Card className="!p-8 text-center mb-6">
                  <h1 className="text-2xl font-black mb-6">
                    {question.type.includes('interval')
                      ? '这是什么音程？'
                      : question.type.includes('chord')
                        ? '这是什么和弦？'
                        : question.type === 'melody'
                          ? '这是什么旋律？'
                          : '这是什么音？'}
                  </h1>
                  <button
                    type="button"
                    aria-label="播放题目"
                    onClick={playQuestion}
                    className="w-32 h-32 mx-auto mb-5 rounded-full bg-primary text-white border-4 border-dark shadow-neo flex items-center justify-center"
                  >
                    <Volume2 className="w-14 h-14" />
                  </button>
                  <p className="font-bold text-slate-500">点击播放音符</p>
                </Card>
                <div className="grid grid-cols-2 gap-4">
                  {question.choices.map((choice) => (
                    <Button
                      key={choice.value}
                      variant={feedback && choice.value === question.correctValue ? 'secondary' : 'white'}
                      className={`min-h-20 px-3 py-5 break-words ${feedback && selected === choice.value && !isCorrect ? '!bg-red-500 !text-white' : ''}`}
                      disabled={!!feedback}
                      onClick={() => selectAnswer(choice.value)}
                    >
                      {choice.label}
                    </Button>
                  ))}
                </div>
                {feedback && (
                  <div className="mt-6">
                    <FeedbackCard
                      isCorrect={isCorrect}
                      {...feedback}
                      onPlayCorrect={!isCorrect ? playQuestion : undefined}
                    />
                    {!isCorrect && (
                      <Button className="mt-4 w-full" onClick={() => next(correctCount)}>
                        继续
                        <ArrowRight className="w-5 h-5" />
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}
        {gameState === 'result' && (
          <Card className="!p-7 text-center max-w-md mx-auto my-6">
            <div className="flex justify-center gap-3 mb-5">
              {[1, 2, 3].map((star) => (
                <Star
                  key={star}
                  className={`w-12 h-12 ${star <= starsFor(score) ? 'text-yellow-400 fill-yellow-400' : 'text-slate-200'}`}
                />
              ))}
            </div>
            <h1 className="text-3xl font-black mb-4">
              {!passed ? '再接再厉！' : !user || saveStatus === 'saved' ? '课程完成！' : '答题完成'}
            </h1>
            <p className="text-6xl font-black text-primary">{score}</p>
            <p className="font-bold text-slate-500 mt-3 mb-6">
              {correctCount} / {totalQuestions} 正确
            </p>
            {user && saveStatus === 'saving' && (
              <p role="status" className="mb-5 font-bold">
                正在保存进度…
              </p>
            )}
            {user && saveStatus === 'saved' && (
              <p role="status" className="mb-5 rounded-xl bg-primary/10 p-4 font-black text-primary">
                {settlement?.firstCompletion
                  ? `+${lesson.xp_reward} XP`
                  : passed
                    ? '练习已保存，首次通关奖励已领取'
                    : '本次练习已保存'}
              </p>
            )}
            {user && saveStatus === 'error' && (
              <div role="alert" className="mb-5 rounded-xl bg-amber-50 p-4 text-amber-900">
                <p className="font-black">进度尚未保存</p>
                <p className="my-2 text-sm break-words">{saveError}</p>
                <Button className="w-full" onClick={() => void saveResult()}>
                  重试保存
                </Button>
              </div>
            )}
            {!user && <p className="bg-amber-50 p-4 mb-5 font-bold rounded-xl">💡 登录后可保存学习进度</p>}
            {settlement?.passed && settlement.nextLessonId && (
              <Button className="w-full mb-3" onClick={() => navigate(`/lesson/${settlement.nextLessonId}`)}>
                下一关
                <ArrowRight className="w-5 h-5" />
              </Button>
            )}
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="secondary" onClick={() => navigate(`/learn/skill/${lesson.skill_id}`)}>
                <List className="w-5 h-5" />
                返回目录
              </Button>
              <Button onClick={retry} disabled={saveStatus === 'saving'}>
                <RotateCcw className="w-5 h-5" />
                {passed ? '再练一次' : '重试'}
              </Button>
            </div>
          </Card>
        )}
      </main>
      <LoginPrompt
        isOpen={showLoginPrompt}
        onClose={() => setShowLoginPrompt(false)}
        completedLessons={guestLessonCount}
        trigger="lessons"
      />
    </div>
  );
};
