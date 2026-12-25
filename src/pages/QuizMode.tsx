import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { PianoKeyboard } from '../components/game/PianoKeyboard';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { getRandomNote, getFrequency, getNoteName } from '../utils/musicTheory';
import { ArrowLeft, Play, Volume2, Trophy, Frown, Check, Settings, Clock, Target, Zap } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { useUserStore } from '../store/useUserStore';
import { supabase } from '../lib/supabase';
import { settleGameScore } from '../services/settlementService';
import { ShareButton } from '../components/ui/ShareButton';
import { useManagedTimeouts } from '../hooks/useManagedTimeouts';

const MotionDiv = motion.div as any;

type GameStatus = 'idle' | 'config' | 'playing' | 'guessing' | 'result' | 'gameover';

// 难度配置
const DIFFICULTY_CONFIG = {
  beginner: { label: '新手引导', range: [60, 64], description: 'C · D · E 三个白键' },
  easy: { label: '简单', range: [60, 72], description: 'C4-C5 中音区' },
  medium: { label: '中等', range: [48, 72], description: 'C3-C5 两个八度' },
  hard: { label: '困难', range: [36, 84], description: 'C2-C6 四个八度' },
};

// 题目数量配置
const QUESTION_COUNTS = [
  { value: 10, label: '10题' },
  { value: 20, label: '20题' },
  { value: 50, label: '50题' },
  { value: 0, label: '无限' },
];

// 时间限制配置
const TIME_LIMITS = [
  { value: 0, label: '不限时' },
  { value: 10, label: '10秒' },
  { value: 5, label: '5秒' },
  { value: 3, label: '3秒' },
];

export const QuizMode = () => {
  const [searchParams] = useSearchParams();
  const guided = searchParams.get('guide') === 'beginner';
  const [status, setStatus] = useState<GameStatus>(guided ? 'config' : 'idle');
  const [targetNote, setTargetNote] = useState<number | null>(null);
  const [selectedNote, setSelectedNote] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestScore, setBestScore] = useState(0);

  // 新增：游戏配置
  const [difficulty, setDifficulty] = useState<keyof typeof DIFFICULTY_CONFIG>(guided ? 'beginner' : 'medium');
  const [questionCount, setQuestionCount] = useState(guided ? 5 : 10);
  const [timeLimit, setTimeLimit] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const questionRef = useRef(0);
  const statusRef = useRef<GameStatus>('idle');
  const gameCountedRef = useRef(false);
  const bestStreakRef = useRef(0);
  const timeoutHandlerRef = useRef<(question: number) => void>(() => {});
  const { schedule, clearAll } = useManagedTimeouts();

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { playNote, stopCurrentNote, isLoading: audioLoading, error: audioError, notice: audioNotice } = useAudioPlayer();
  const [audioBlocked, setAudioBlocked] = useState(false);
  const playbackGeneration = useRef(0);
  const { user, isGuest, updateGuestScore, guestData } = useUserStore();

  // 根据难度获取音域
  const diffConfig = DIFFICULTY_CONFIG[difficulty];
  const MIN_MIDI = diffConfig.range[0];
  const MAX_MIDI = diffConfig.range[1];

  // Load best score on mount
  useEffect(() => {
    if (isGuest) {
      setBestScore(guestData.quizHighScore);
    } else if (user) {
      const loadBestScore = async () => {
        const { data, error } = await supabase
          .from('leaderboard')
          .select('best_score')
          .eq('user_id', user.id)
          .eq('game_mode', 'quiz')
          .maybeSingle();
        if (error) throw error;
        setBestScore(data?.best_score || 0);
      };
      void loadBestScore().catch((error) => console.error('[QuizMode] Error loading best score:', error));
    }
  }, [user, isGuest, guestData.quizHighScore]);

  const saveScore = async (finalScore: number, _finalStreak: number, countGame = false) => {
    if (isGuest) {
      if (countGame) updateGuestScore('quiz', finalScore, 1, _finalStreak);
      else useUserStore.setState((state) => ({ guestData: {
        ...state.guestData,
        quizHighScore: Math.max(state.guestData.quizHighScore, finalScore),
        quizBestStreak: Math.max(state.guestData.quizBestStreak, _finalStreak),
      } }));
      if (finalScore > bestScore) {
        setBestScore(finalScore);
      }
      return;
    }

    if (!user) {
      console.log('[QuizMode] No user, skipping score save');
      return;
    }

    if (finalScore === 0 && !countGame) return;

    try {
      const result = await settleGameScore('quiz', finalScore, 1, countGame);
      setBestScore(result.bestScore);
    } catch (err) {
      console.error('[QuizMode] Unexpected error saving score:', err);
    }
  };

  const clearTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  useEffect(() => () => { playbackGeneration.current += 1; clearTimer(); clearAll(); stopCurrentNote(); }, [clearTimer, clearAll, stopCurrentNote]);

  const changeStatus = (next: GameStatus) => {
    statusRef.current = next;
    setStatus(next);
  };

  const finishGame = (finalScore = score, finalStreak = bestStreakRef.current) => {
    if (gameCountedRef.current) return;
    gameCountedRef.current = true;
    clearTimer();
    clearAll();
    playbackGeneration.current += 1;
    stopCurrentNote();
    changeStatus('gameover');
    void saveScore(finalScore, finalStreak, true);
  };

  const beginQuestionSound = async (note: number, question: number) => {
    const generation = ++playbackGeneration.current;
    setAudioBlocked(false);
    const started = await playNote(getFrequency(note), 1.2, 'sine');
    if (generation !== playbackGeneration.current || question !== questionRef.current || statusRef.current !== 'playing') return;
    if (started === false) { setAudioBlocked(true); return; }
    changeStatus('guessing');
    if (timeLimit > 0) {
      let remaining = timeLimit;
      setTimeLeft(remaining);
      timerRef.current = setInterval(() => {
        remaining -= 1;
        setTimeLeft(remaining);
        if (remaining <= 0) { clearTimer(); timeoutHandlerRef.current(question); }
      }, 1000);
    }
  };

  const startNewRound = () => {
    clearTimer();
    clearAll();
    stopCurrentNote();
    const question = ++questionRef.current;
    const rolled = getRandomNote(MIN_MIDI, MAX_MIDI);
    const note = difficulty === 'beginner' ? [60, 62, 64].reduce((best, candidate) => Math.abs(candidate - rolled) < Math.abs(best - rolled) ? candidate : best) : rolled;
    setTargetNote(note);
    setSelectedNote(null);
    setCurrentQuestion(question);
    changeStatus('playing');
    void beginQuestionSound(note, question);
  };

  const startGame = () => {
    clearAll();
    questionRef.current = 0;
    gameCountedRef.current = false;
    bestStreakRef.current = 0;
    setScore(0);
    setStreak(0);
    setCorrectAnswers(0);
    setAnsweredCount(0);
    startNewRound();
  };

  timeoutHandlerRef.current = (question) => {
    if (statusRef.current !== 'guessing' || question !== questionRef.current) return;
    changeStatus('result');
    setSelectedNote(null);
    setStreak(0);
    setAnsweredCount((count) => count + 1);
    if (questionCount > 0 && question >= questionCount) {
      schedule(() => finishGame(), 1500);
    }
  };

  const playTargetNote = () => {
    if (targetNote === null) return;
    if (statusRef.current === 'playing') void beginQuestionSound(targetNote, questionRef.current);
    else void playNote(getFrequency(targetNote), 1.2, 'sine');
  };

  const handleNoteClick = (midi: number) => {
    if (statusRef.current !== 'guessing') return;
    clearTimer();
    setSelectedNote(midi);
    changeStatus('result');
    setAnsweredCount((count) => count + 1);
    void playNote(getFrequency(midi), 0.4, 'sine');
    const isCorrect = midi === targetNote;
    const newScore = isCorrect ? score + 10 + streak * 2 : score;
    const newStreak = isCorrect ? streak + 1 : 0;
    if (isCorrect) {
      setScore(newScore);
      setCorrectAnswers((count) => count + 1);
      confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 }, colors: ['#7F5AF0', '#2CB67D', '#FF8906'] });
    }
    setStreak(newStreak);
    bestStreakRef.current = Math.max(bestStreakRef.current, newStreak);
    void saveScore(newScore, bestStreakRef.current);
    if (questionCount > 0 && questionRef.current >= questionCount) {
      schedule(() => finishGame(newScore), 1500);
    }
  };

  const goToConfig = () => {
    clearTimer();
    clearAll();
    playbackGeneration.current += 1;
    stopCurrentNote();
    changeStatus('config');
  };

  return (
    <div className="min-h-screen bg-light-bg text-dark p-3 md:p-6 flex flex-col font-sans overflow-x-hidden">
      {(audioError || audioBlocked) && <div role="alert" className="mx-auto mb-3 w-full max-w-3xl rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{status === 'playing' ? '声音尚未播放，答题计时已暂停。请检查静音设置后' : '声音播放遇到问题，请检查静音设置后'}<button className="ml-2 font-bold underline" onClick={playTargetNote}>重新播放</button></div>}
      {audioNotice && <p role="status" className="mx-auto mb-3 max-w-3xl text-xs text-slate-600">{audioNotice}</p>}
      {/* Header */}
      <header className="flex justify-between items-center mb-4 md:mb-8 max-w-6xl mx-auto w-full gap-2">
        <Link to="/practice">
          <Button aria-label="返回" variant="ghost" size="sm" className="shrink-0" onClick={() => {
            if (['playing', 'guessing', 'result'].includes(statusRef.current)) finishGame();
          }}>
            <ArrowLeft className="w-4 h-4 md:w-5 md:h-5 mr-1 md:mr-2" />
            <span className="hidden sm:inline">返回</span>
          </Button>
        </Link>
        <div className="flex gap-2 md:gap-4 items-center">
          {questionCount === 0 && ['playing', 'guessing', 'result'].includes(status) && (
            <Button size="sm" variant="outline" onClick={() => finishGame()}>结束练习</Button>
          )}
          {/* 限时显示 */}
          {timeLimit > 0 && status === 'guessing' && (
            <Card className={`!p-2 md:!p-3 !py-1 md:!py-2 flex items-center gap-1 md:gap-2 ${
              timeLeft <= 3 ? 'bg-red-500 text-white animate-pulse' : 'bg-white'
            }`}>
              <Clock className="w-4 h-4" />
              <span className="font-bold">{timeLeft}s</span>
            </Card>
          )}
          {/* 题目进度 */}
          {questionCount > 0 && status !== 'idle' && status !== 'config' && (
            <Card className="!p-2 md:!p-3 !py-1 md:!py-2 flex items-center gap-1 md:gap-2 bg-white">
              <Target className="w-4 h-4 text-primary" />
              <span className="font-bold text-sm">{currentQuestion}/{questionCount}</span>
            </Card>
          )}
          {score > 0 && (
            <ShareButton score={score} mode="听音辨位" />
          )}
          <Card className="!p-2 md:!p-3 !py-1 md:!py-2 flex items-center gap-1 md:gap-2 bg-white">
            <Trophy className="w-4 h-4 md:w-5 md:h-5 text-accent" />
            <span className="font-bold text-sm md:text-base">{score}</span>
            {bestScore > 0 && (
              <span className="text-xs text-slate-400 hidden sm:inline">/ 最高 {bestScore}</span>
            )}
          </Card>
          <Card className="!p-2 md:!p-3 !py-1 md:!py-2 flex items-center gap-1 md:gap-2 bg-white">
            <div className="w-4 h-4 md:w-5 md:h-5 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold">
              {streak}
            </div>
            <span className="font-bold text-sm md:text-base hidden sm:inline">连击</span>
          </Card>
        </div>
      </header>

      <main className="flex-1 flex flex-col max-w-6xl mx-auto w-full relative">
        {/* Center Content: Play Button & Feedback */}
        <div className="flex-1 flex flex-col items-center justify-center w-full min-h-0">
            {/* Play Button / Start Area */}
            <div className="shrink-0 mb-4 md:mb-8 relative z-10">
                <MotionDiv
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="relative"
                >
                  {status === 'idle' ? (
                     <div className="text-center px-4">
                       <h2 className="text-2xl md:text-4xl font-black mb-4 md:mb-6">🎧 听音辨位</h2>
                       <p className="text-slate-500 mb-6">听音符，在钢琴上找到它的位置</p>
                       <div className="mb-5 rounded-2xl bg-[#201e39] p-5 text-left text-white">
                         <p className="text-xs font-bold tracking-widest text-[#b6edda]">第一次练习 · 推荐</p>
                         <p className="mt-2 text-sm leading-6 text-white/80">先听参考音，再从 C、D、E 中找到答案。不限时，慢慢建立听觉印象。</p>
                         <button onClick={() => { setDifficulty('beginner'); setQuestionCount(5); setTimeLimit(0); goToConfig(); }} className="mt-4 rounded-xl bg-[#b6edda] px-5 py-3 text-sm font-bold text-[#201e39]">开始新手引导</button>
                       </div>
                       <div className="flex flex-col sm:flex-row gap-3 justify-center">
                         <Button size="lg" onClick={goToConfig} variant="outline" className="px-6 py-4">
                           <Settings className="w-5 h-5 mr-2" />
                           游戏设置
                         </Button>
                         <Button size="lg" onClick={startGame} className="px-8 py-4">
                           <Play className="w-6 h-6 mr-2" />
                           快速开始
                         </Button>
                       </div>
                     </div>
                  ) : status === 'config' && difficulty === 'beginner' ? (
                    <div className="w-full max-w-md rounded-[28px] border border-[#e8e5ef] bg-white p-6 text-left sm:p-8">
                      <p className="text-xs font-bold tracking-widest text-[#6845e6]">新手引导 · 5 道练习</p>
                      <h2 className="mt-3 text-2xl font-bold text-[#201e39]">先认识 C、D、E</h2>
                      <p className="mt-3 text-sm leading-7 text-slate-500">先听参考音 C4。D4 比它高一点，E4 更高一点。每题都可以重听，不限时，慢慢找就好。</p>
                      <div className="my-6 grid grid-cols-3 gap-3">{['C4','D4','E4'].map((name) => <div key={name} className="rounded-xl border border-[#ded8ef] bg-[#f8f7fc] py-5 text-center text-lg font-bold text-[#201e39]">{name}</div>)}</div>
                      <button disabled={audioLoading} className="mb-4 w-full rounded-xl bg-[#ece7ff] px-5 py-3 text-sm font-bold text-[#6845e6]" onClick={() => { void playNote(getFrequency(60), 0.8); }}>听参考音 C4</button>
                      <Button className="w-full !rounded-xl !border-0 !bg-[#6845e6] !py-3.5 !shadow-none" onClick={startGame}>开始游戏</Button>
                      <button className="mt-4 w-full text-xs text-slate-500" onClick={() => { setDifficulty('medium'); setQuestionCount(10); }}>我想练完整键盘 →</button>
                    </div>
                  ) : status === 'config' ? (
                     <div className="text-center px-4 w-full max-w-md">
                       <h2 className="text-2xl font-black mb-6">⚙️ 游戏设置</h2>

                       {/* 难度选择 */}
                       <div className="mb-6">
                         <p className="font-bold mb-3 text-left">难度</p>
                         <div className="grid grid-cols-2 gap-2">
                           {(Object.keys(DIFFICULTY_CONFIG) as Array<keyof typeof DIFFICULTY_CONFIG>).map(key => (
                             <button
                               key={key}
                               onClick={() => setDifficulty(key)}
                               className={`p-3 rounded-xl border-3 border-dark font-bold transition-all ${
                                 difficulty === key
                                   ? 'bg-primary text-white shadow-neo'
                                   : 'bg-white hover:bg-slate-50'
                               }`}
                             >
                               <div>{DIFFICULTY_CONFIG[key].label}</div>
                               <div className="text-xs opacity-70">{DIFFICULTY_CONFIG[key].description}</div>
                             </button>
                           ))}
                         </div>
                       </div>

                       {/* 题目数量 */}
                       <div className="mb-6">
                         <p className="font-bold mb-3 text-left">题目数量</p>
                         <div className="grid grid-cols-4 gap-2">
                           {QUESTION_COUNTS.map(q => (
                             <button
                               key={q.value}
                               onClick={() => setQuestionCount(q.value)}
                               className={`p-3 rounded-xl border-3 border-dark font-bold transition-all ${
                                 questionCount === q.value
                                   ? 'bg-secondary text-white shadow-neo'
                                   : 'bg-white hover:bg-slate-50'
                               }`}
                             >
                               {q.label}
                             </button>
                           ))}
                         </div>
                       </div>

                       {/* 时间限制 */}
                       <div className="mb-8">
                         <p className="font-bold mb-3 text-left">⏱️ 每题时限</p>
                         <div className="grid grid-cols-4 gap-2">
                           {TIME_LIMITS.map(t => (
                             <button
                               key={t.value}
                               onClick={() => setTimeLimit(t.value)}
                               className={`p-3 rounded-xl border-3 border-dark font-bold transition-all ${
                                 timeLimit === t.value
                                   ? 'bg-accent text-dark shadow-neo'
                                   : 'bg-white hover:bg-slate-50'
                               }`}
                             >
                               {t.label}
                             </button>
                           ))}
                         </div>
                       </div>

                       <div className="flex gap-3">
                         <Button variant="outline" onClick={() => changeStatus('idle')} className="flex-1 py-4">
                           返回
                         </Button>
                         <Button onClick={startGame} className="flex-1 py-4">
                           <Play className="w-5 h-5 mr-2" />
                           开始游戏
                         </Button>
                       </div>
                     </div>
                  ) : status === 'gameover' ? (
                     <div className="text-center px-4 w-full max-w-md">
                       <div className="bg-white border-3 border-dark rounded-2xl shadow-neo p-6 mb-6">
                         <h2 className="text-3xl font-black mb-2">🎉 游戏结束</h2>
                         <div className="grid grid-cols-2 gap-4 my-6">
                           <div className="bg-primary/10 rounded-xl p-4 border-2 border-primary">
                             <p className="text-3xl font-black text-primary">{score}</p>
                             <p className="text-sm font-bold text-slate-500">总得分</p>
                           </div>
                           <div className="bg-secondary/10 rounded-xl p-4 border-2 border-secondary">
                             <p className="text-3xl font-black text-secondary">{correctAnswers}/{questionCount || answeredCount}</p>
                             <p className="text-sm font-bold text-slate-500">正确率</p>
                           </div>
                         </div>
                         {score > bestScore && (
                           <div className="bg-accent/20 rounded-xl p-3 mb-4 border-2 border-accent">
                             <p className="font-black text-accent">🏆 新纪录！</p>
                           </div>
                         )}
                       </div>
                       <div className="flex gap-3">
                         <Button variant="outline" onClick={goToConfig} className="flex-1 py-4">
                           <Settings className="w-5 h-5 mr-2" />
                           设置
                         </Button>
                         <Button onClick={startGame} className="flex-1 py-4">
                           <Zap className="w-5 h-5 mr-2" />
                           再来一局
                         </Button>
                       </div>
                     </div>
                  ) : (
                    <div className="flex flex-col items-center gap-4 md:gap-6">
                       <Button
                        onClick={() => playTargetNote()}
                        variant="secondary"
                        className="w-24 h-24 md:w-32 md:h-32 rounded-full !p-0 flex items-center justify-center border-4 border-dark shadow-neo-lg"
                       >
                         <Volume2 className="w-12 h-12 md:w-16 md:h-16" />
                       </Button>
                       <p className="text-base md:text-xl font-bold opacity-60">
                         {status === 'playing' ? (audioLoading ? "正在准备声音，计时尚未开始…" : "点击重听以播放声音") : status === 'guessing' ? "聆听并辨认音符" : "结果"}
                       </p>
                    </div>
                  )}
                </MotionDiv>
            </div>

            {/* Feedback Area - Fixed Height Container to prevent jump */}
            <div className={`h-[180px] md:h-[240px] w-full flex items-center justify-center relative z-10 px-4 ${['idle', 'config', 'gameover'].includes(status) ? 'hidden' : ''}`}>
               <AnimatePresence mode="wait">
                  {status === 'result' && (
                    <MotionDiv
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.95 }}
                      className="flex flex-col items-center w-full max-w-md"
                    >
                      {selectedNote === targetNote ? (
                        <div className="w-full bg-secondary text-white p-4 md:p-6 rounded-xl border-3 border-dark shadow-neo flex items-center gap-3 md:gap-4">
                          <Check className="w-8 h-8 md:w-10 md:h-10 shrink-0" />
                          <div className="text-left min-w-0">
                            <p className="font-bold text-lg md:text-xl">回答正确！</p>
                            <p className="opacity-90 text-sm md:text-base truncate">正确答案是 {getNoteName(targetNote!).fullName}</p>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full bg-accent text-white p-4 md:p-6 rounded-xl border-3 border-dark shadow-neo flex items-center gap-3 md:gap-4">
                          <Frown className="w-8 h-8 md:w-10 md:h-10 shrink-0 text-dark" />
                          <div className="text-left text-dark min-w-0">
                            <p className="font-bold text-lg md:text-xl">哎呀！</p>
                            <p className="opacity-90 text-sm md:text-base truncate">{selectedNote === null ? `时间到，正确是 ${getNoteName(targetNote!).fullName}` : `正确是 ${getNoteName(targetNote!).fullName}，你选了 ${getNoteName(selectedNote).fullName}`}</p>
                          </div>
                        </div>
                      )}

                      {/* 只在还有题目或无限模式时显示下一题 */}
                      {(questionCount === 0 || currentQuestion < questionCount) && (
                        <Button onClick={startNewRound} className="mt-4 md:mt-8 px-6 md:px-8 py-2 md:py-3 text-base md:text-lg w-full max-w-xs" size="lg">
                          下一题 <ArrowLeft className="w-5 h-5 md:w-6 md:h-6 ml-2 rotate-180" />
                        </Button>
                      )}
                    </MotionDiv>
                  )}
               </AnimatePresence>
            </div>
        </div>

        {/* Bottom: Piano - Fixed at bottom */}
        <div className={`shrink-0 w-full pb-2 md:pb-4 pt-2 overflow-x-auto hide-scrollbar ${difficulty === 'beginner' && ['idle', 'config'].includes(status) ? 'hidden' : ''}`}>
           {difficulty === 'beginner' ? <div className="mx-auto max-w-md">
             <button disabled={status === 'playing' || audioLoading} className="mx-auto mb-3 block text-sm font-bold text-[#6845e6] disabled:opacity-40" onClick={() => { void playNote(getFrequency(60), 0.8); }}>听参考音 C4</button>
             <div className="grid grid-cols-3 gap-3">{[60, 62, 64].map((midi) => <button key={midi} disabled={status !== 'guessing'} onClick={() => handleNoteClick(midi)} className={`rounded-2xl border-2 p-6 text-xl font-bold disabled:opacity-60 ${status === 'result' && targetNote === midi ? 'border-emerald-500 bg-emerald-100' : 'border-[#201e39] bg-white text-[#201e39]'}`}>{getNoteName(midi).fullName}</button>)}</div>
           </div> : <PianoKeyboard
              startMidi={MIN_MIDI}
              endMidi={MAX_MIDI}
              onNoteClick={handleNoteClick}
              activeNotes={status === 'guessing' ? [] : []}
              correctNotes={status === 'result' ? [targetNote!] : []}
              wrongNotes={status === 'result' && selectedNote !== targetNote ? [selectedNote!] : []}
              disabled={status !== 'guessing'}
            />}
        </div>
      </main>
    </div>
  );
};
