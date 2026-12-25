import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Volume2, Star, RotateCcw, Home, Trophy } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { withSaveDeadline } from '../utils/withSaveDeadline';
import { useUserStore } from '../store/useUserStore';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { getMidiNoteName, getFrequency } from '../utils/musicTheory';
import { checkAndUnlockAchievements, updateStreak } from '../utils/achievementChecker';
import { useManagedTimeouts } from '../hooks/useManagedTimeouts';
import {
  generateDailyQuestions,
  dailyChallengeType,
  INTERVAL_LABELS,
} from '../features/dailyChallenge/content';
import type { DailyQuestion } from '../features/dailyChallenge/content';
import { LessonSingingExercise } from '../features/lessons/LessonSingingExercise';
import { settleDailyChallenge } from '../services/settlementService';

const MotionDiv = motion.div as any;
const MotionButton = motion.button as any;

export const DailyChallenge = () => {
  const navigate = useNavigate();
  const { user } = useUserStore();
  const {
    playNote,
    stopCurrentNote,
    error: audioError,
    notice: audioNotice,
    isLoading: audioLoading,
  } = useAudioPlayer();
  const demoSession = useRef(0);
  const [heardQuestionIndex, setHeardQuestionIndex] = useState<number | null>(null);

  const [challengeDay, setChallengeDay] = useState(() => new Date().getDay());
  const [questions, setQuestions] = useState<DailyQuestion[]>(() => generateDailyQuestions(challengeDay));
  const { schedule, clearAll } = useManagedTimeouts();
  const completedRound = useRef(false);
  const isSpeedChallenge = challengeDay === 5;
  const [deadline, setDeadline] = useState(() => Date.now() + 30_000);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [xpAwarded, setXpAwarded] = useState(0);
  const [gameState, setGameState] = useState<'loading' | 'playing' | 'result'>('playing');
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  // The settlement RPC returns the server's daily best, including earlier rounds.
  const [todayBestScore, setTodayBestScore] = useState(0);

  const currentQuestion = questions[currentQuestionIndex];
  const hasHeardQuestion = heardQuestionIndex === currentQuestionIndex;

  useEffect(
    () => () => {
      demoSession.current += 1;
      stopCurrentNote?.();
    },
    [stopCurrentNote],
  );

  const handlePlayNote = useCallback(async () => {
    if (!currentQuestion || completedRound.current) return;
    const active = ++demoSession.current;
    setHeardQuestionIndex(null);
    if (currentQuestion.kind === 'interval') {
      const started = await playNote(getFrequency(currentQuestion.baseMidi ?? 60), 0.5);
      if (!started || active !== demoSession.current || completedRound.current) return;
      schedule(() => {
        void (async () => {
          if (active !== demoSession.current || completedRound.current) return;
          const secondStarted = await playNote(
            getFrequency((currentQuestion.baseMidi ?? 60) + currentQuestion.targetMidi),
            0.5,
          );
          if (secondStarted && active === demoSession.current && !completedRound.current)
            setHeardQuestionIndex(currentQuestionIndex);
        })();
      }, 650);
    } else {
      const started = await playNote(getFrequency(currentQuestion.targetMidi));
      if (started && active === demoSession.current && !completedRound.current)
        setHeardQuestionIndex(currentQuestionIndex);
    }
  }, [currentQuestion, currentQuestionIndex, playNote, schedule]);

  const labelAnswer = (value: number) =>
    currentQuestion?.kind === 'interval' ? INTERVAL_LABELS[value] : getMidiNoteName(value);

  const handleSelectAnswer = (answer: number | boolean) => {
    if (showFeedback || !currentQuestion || completedRound.current) return;
    if (typeof answer === 'number' && !hasHeardQuestion) return;
    demoSession.current += 1;
    setHeardQuestionIndex(null);
    stopCurrentNote?.();
    const correct = typeof answer === 'boolean' ? answer : answer === currentQuestion.targetMidi;
    setSelectedAnswer(typeof answer === 'number' ? answer : null);
    setIsCorrect(correct);
    setShowFeedback(true);
    const newCorrectCount = correct ? correctCount + 1 : correctCount;
    if (correct) setCorrectCount(newCorrectCount);
    if (typeof answer === 'number' && currentQuestion.kind === 'note') void playNote(getFrequency(answer));

    schedule(() => {
      if (completedRound.current) return;
      if (currentQuestionIndex < questions.length - 1) {
        setCurrentQuestionIndex((prev) => prev + 1);
        setSelectedAnswer(null);
        setShowFeedback(false);
      } else {
        handleGameComplete(newCorrectCount);
      }
    }, 1200);
  };

  const saveScore = useCallback(
    async (finalCorrectCount: number) => {
      const score = Math.round((finalCorrectCount / questions.length) * 100);
      if (!user) return;

      setSaveState('saving');
      setXpAwarded(0);
      try {
        const result = await withSaveDeadline(settleDailyChallenge(score, dailyChallengeType(challengeDay)));
        setTodayBestScore(result.bestScore);
        setXpAwarded(result.xpAwarded);
        setSaveState('saved');
        window.dispatchEvent(new Event('mc:xp-updated'));
        if (result.firstCompletion) {
          // The challenge is saved even if an optional follow-up request fails.
          void Promise.all([updateStreak(user.id), checkAndUnlockAchievements(user.id)]).catch((error) =>
            console.warn('[DailyChallenge] Follow-up failed:', error),
          );
        }
      } catch (err) {
        setSaveState('error');
        console.error('[DailyChallenge] Error saving score:', err);
      }
    },
    [user, questions.length, challengeDay],
  );

  const handleGameComplete = useCallback(
    (finalCorrectCount: number) => {
      if (completedRound.current) return;
      completedRound.current = true;
      demoSession.current += 1;
      stopCurrentNote?.();
      clearAll();
      setGameState('result');
      void saveScore(finalCorrectCount);
    },
    [saveScore, clearAll, stopCurrentNote],
  );

  useEffect(() => {
    if (!isSpeedChallenge || gameState !== 'playing') return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (!remaining) handleGameComplete(correctCount);
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [isSpeedChallenge, gameState, deadline, correctCount, handleGameComplete]);

  const getScore = () => {
    return Math.round((correctCount / questions.length) * 100);
  };

  const getStars = () => {
    const score = getScore();
    if (score >= 90) return 3;
    if (score >= 70) return 2;
    if (score >= 50) return 1;
    return 0;
  };

  if (gameState === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-accent to-orange-500">
        <MotionDiv
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
          className="w-12 h-12 border-4 border-white border-t-transparent rounded-full"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-accent to-orange-500 flex flex-col">
      {/* Header */}
      <header className="p-4 flex items-center justify-between">
        <MotionButton
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="p-2 bg-white/20 rounded-xl border-2 border-white/30 backdrop-blur-sm"
          onClick={() => navigate('/compete')}
        >
          <X className="w-5 h-5 text-white" />
        </MotionButton>

        {/* Progress Bar */}
        {gameState === 'playing' && (
          <>
            <div className="flex-1 mx-4 max-w-md">
              <div className="h-3 bg-white/30 rounded-full overflow-hidden">
                <MotionDiv
                  className="h-full bg-white rounded-full"
                  initial={{ width: 0 }}
                  animate={{
                    width: `${((currentQuestionIndex + (showFeedback ? 1 : 0)) / questions.length) * 100}%`,
                  }}
                  transition={{ duration: 0.3 }}
                />
              </div>
            </div>

            <div className="px-3 py-1 bg-white/20 text-white font-black rounded-lg border-2 border-white/30">
              {currentQuestionIndex + 1}/{questions.length}
            </div>
          </>
        )}
      </header>

      {/* Title */}
      {gameState === 'playing' && (
        <div className="text-center mb-4">
          <h1 className="text-2xl font-black text-white flex items-center justify-center gap-2">
            <Trophy className="w-6 h-6" />
            每日挑战
          </h1>
          {audioLoading && (
            <p role="status" className="mt-2 text-sm text-white">
              正在准备声音，计时继续进行
            </p>
          )}
          {audioError && (
            <p role="alert" className="mx-auto mt-2 max-w-md rounded-xl bg-white/90 p-3 text-sm text-red-700">
              {audioError} 可点击播放按钮重试。
            </p>
          )}
          {audioNotice && <p className="mx-auto mt-2 max-w-md text-xs text-white">{audioNotice}</p>}
          {isSpeedChallenge && (
            <>
              <p role="timer" className="mt-2 font-black text-white">
                剩余 {secondsLeft} 秒
              </p>
              <p className="mt-1 text-xs text-white/80">从进入挑战开始整场计时，试听和等待也计入30秒。</p>
            </>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 w-full max-w-2xl mx-auto">
        <AnimatePresence mode="wait">
          {gameState === 'playing' && currentQuestion?.kind === 'sing' && (
            <MotionDiv key={currentQuestionIndex} className="w-full">
              <LessonSingingExercise
                question={{
                  type: 'sing',
                  targetMidi: currentQuestion.targetMidi,
                  singingTargets: [currentQuestion.targetMidi],
                  choices: [],
                  correctValue: '',
                  tolerance: 50,
                  duration: 2000,
                }}
                onComplete={handleSelectAnswer}
              />
            </MotionDiv>
          )}
          {gameState === 'playing' && currentQuestion && currentQuestion.kind !== 'sing' && (
            <MotionDiv
              key={currentQuestionIndex}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="w-full"
            >
              <Card className="!p-8 text-center relative overflow-hidden mb-6">
                <h2 className="text-2xl font-black text-dark mb-8">
                  {currentQuestion.kind === 'interval' ? '这两个音相隔什么音程？' : '这是什么音？'}
                </h2>

                {/* Play Button */}
                <MotionButton
                  className="w-32 h-32 rounded-full bg-accent flex items-center justify-center mx-auto mb-6 shadow-neo border-4 border-dark"
                  whileHover={{ scale: 1.05, rotate: 5 }}
                  whileTap={{ scale: 0.95 }}
                  aria-label="播放题目"
                  onClick={() => void handlePlayNote()}
                >
                  <Volume2 className="w-14 h-14 text-white" />
                </MotionButton>

                <p className="text-slate-500 font-bold">
                  {currentQuestion.kind === 'interval' ? '先依次播放两个音，再作答' : '先播放音符，再作答'}
                </p>
              </Card>

              {/* Options */}
              <div className="grid grid-cols-2 gap-4">
                {currentQuestion.options?.map((midi) => {
                  const isSelected = selectedAnswer === midi;
                  const isCorrectAnswer = midi === currentQuestion.targetMidi;

                  let bgColor = 'bg-white hover:bg-slate-50';
                  let borderColor = 'border-dark';
                  let textColor = 'text-dark';

                  if (showFeedback) {
                    if (isCorrectAnswer) {
                      bgColor = 'bg-secondary';
                      textColor = 'text-white';
                    } else if (isSelected && !isCorrectAnswer) {
                      bgColor = 'bg-red-500';
                      borderColor = 'border-red-700';
                      textColor = 'text-white';
                    }
                  }

                  return (
                    <MotionButton
                      key={midi}
                      className={`
                        p-6 rounded-2xl font-black text-xl border-3 transition-all shadow-neo-sm
                        ${bgColor} ${borderColor} ${textColor}
                        ${showFeedback ? 'cursor-default' : 'cursor-pointer'}
                      `}
                      whileHover={!showFeedback ? { scale: 1.02, y: -2 } : {}}
                      whileTap={!showFeedback ? { scale: 0.98 } : {}}
                      onClick={() => handleSelectAnswer(midi)}
                      disabled={showFeedback || !hasHeardQuestion}
                    >
                      {labelAnswer(midi)}
                    </MotionButton>
                  );
                })}
              </div>

              {/* Feedback */}
              <AnimatePresence>
                {showFeedback && (
                  <MotionDiv
                    initial={{ opacity: 0, y: 20, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className={`mt-6 p-4 rounded-xl border-3 border-dark shadow-neo-sm ${isCorrect ? 'bg-secondary text-white' : 'bg-red-500 text-white'}`}
                  >
                    <p className="font-black text-lg">
                      {isCorrect ? '正确！🎉' : `错误，正确答案是 ${labelAnswer(currentQuestion.targetMidi)}`}
                    </p>
                  </MotionDiv>
                )}
              </AnimatePresence>
            </MotionDiv>
          )}

          {gameState === 'result' && (
            <MotionDiv
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full max-w-md text-center"
            >
              <Card className="!p-8 !bg-white text-dark border-3 border-dark shadow-neo">
                {/* Stars */}
                <div className="flex justify-center gap-3 mb-6">
                  {[1, 2, 3].map((i) => (
                    <MotionDiv
                      key={i}
                      initial={{ opacity: 0, scale: 0, rotate: -180 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      transition={{ delay: i * 0.2, type: 'spring' }}
                    >
                      <Star
                        className={`w-14 h-14 ${i <= getStars() ? 'text-yellow-400 fill-yellow-400 drop-shadow-md' : 'text-slate-200'}`}
                        strokeWidth={2.5}
                      />
                    </MotionDiv>
                  ))}
                </div>

                <h2 className="text-3xl font-black mb-2 text-dark">挑战完成！</h2>

                <div className="my-6">
                  <p className="text-6xl font-black text-accent drop-shadow-sm">{getScore()}</p>
                  <p className="text-slate-500 font-bold mt-2">
                    {correctCount} / {questions.length} 正确
                  </p>
                </div>

                {user && saveState === 'saved' && xpAwarded > 0 && (
                  <MotionDiv
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="bg-accent/10 rounded-xl p-4 mb-8 border-2 border-accent/20"
                  >
                    <p className="text-accent font-black text-xl">+{xpAwarded} XP</p>
                    <p className="text-sm text-slate-500 font-medium">每日挑战奖励</p>
                  </MotionDiv>
                )}

                {user && saveState === 'saved' && (
                  <div className="bg-slate-100 rounded-xl p-4 mb-8 border-2 border-slate-200">
                    <p className="text-slate-600 font-bold">今日最高分: {todayBestScore}</p>
                  </div>
                )}

                {user && saveState === 'saving' && (
                  <p role="status" className="mb-4 font-bold">
                    正在保存成绩…
                  </p>
                )}
                {user && saveState === 'error' && (
                  <div role="alert" className="mb-4 rounded-xl bg-red-100 p-4 text-red-700">
                    <p>成绩保存失败，尚未确认奖励。请重试。</p>
                    <Button onClick={() => void saveScore(correctCount)}>重试保存</Button>
                  </div>
                )}
                {!user && (
                  <div className="bg-amber-100 rounded-xl p-4 mb-8 text-amber-800 border-2 border-amber-200">
                    <p className="font-bold">
                      本次为游客体验，成绩仅在本页展示。登录后完成的挑战可保存，并领取当日首次奖励。
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-4">
                  <Button className="w-full py-4 text-lg" onClick={() => navigate('/compete')}>
                    <Home className="w-5 h-5 mr-2" />
                    返回竞技场
                  </Button>

                  <Button
                    variant="secondary"
                    disabled={saveState === 'saving' || saveState === 'error'}
                    className="w-full py-3"
                    onClick={() => {
                      demoSession.current += 1;
                      setHeardQuestionIndex(null);
                      completedRound.current = false;
                      setDeadline(Date.now() + 30_000);
                      setSecondsLeft(30);
                      setSaveState('idle');
                      setXpAwarded(0);
                      setCurrentQuestionIndex(0);
                      setCorrectCount(0);
                      setSelectedAnswer(null);
                      setShowFeedback(false);
                      const day = new Date().getDay();
                      setChallengeDay(day);
                      setQuestions(generateDailyQuestions(day));
                      setGameState('playing');
                    }}
                  >
                    <RotateCcw className="w-5 h-5 mr-2" />
                    再挑战一次
                  </Button>
                </div>
              </Card>
            </MotionDiv>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};
