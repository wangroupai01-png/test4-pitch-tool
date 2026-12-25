import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  Headphones,
  Play,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { Brand } from '../components/game/XPBar';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { supabase } from '../lib/supabase';
import { useUserStore } from '../store/useUserStore';
import { getFrequency } from '../utils/musicTheory';
import { recommendation, onboardingFields } from '../utils/onboarding';
import { storeGoal, loadGoal } from '../features/training/plan';

interface Probe {
  question: string;
  hint: string;
  low: number;
  options: string[];
  offsets: number[];
  explanation: string;
}
// Independent intervals. Each trial starts from a fresh reference, never from the previous trial.
const probes: Probe[] = [
  {
    question: '第二个音更高，还是更低？',
    hint: '先听两个音，只判断高低方向。',
    low: 64,
    options: ['更高', '更低'],
    offsets: [5, -5],
    explanation: '两个音相隔 5 个半音。听第二个音相对于第一个音的方向。',
  },
  {
    question: '第二个音发生了什么变化？',
    hint: '这次的距离更小，留意音高有没有变化。',
    low: 64,
    options: ['升高', '没有变化', '降低'],
    offsets: [1, 0, -1],
    explanation: '半音是钢琴上紧挨着的两个键之间的音高距离，黑键也算。',
  },
  {
    question: '从 Do 出发，第二个音是什么？',
    hint: '第一个音是 C4（Do）。在心里接着唱一遍 Do、Re、Mi。',
    low: 60,
    options: ['C4 · Do', 'D4 · Re', 'E4 · Mi'],
    offsets: [0, 2, 4],
    explanation: 'Re 比 Do 高两个半音，Mi 比 Do 高四个半音。',
  },
  {
    question: '这两个音相隔几度？',
    hint: '第一个音是 C4，第二个音在它上方。',
    low: 60,
    options: ['大三度', '纯四度', '纯五度'],
    offsets: [4, 5, 7],
    explanation: '大三度、纯四度和纯五度分别相隔 4、5 和 7 个半音。',
  },
  {
    question: '最后一组，听出音程的细微区别。',
    hint: '试着听出音程的宽窄。需要时可以重听。',
    low: 62,
    options: ['纯四度', '增四度', '纯五度'],
    offsets: [5, 6, 7],
    explanation: '增四度相隔 6 个半音，比纯四度宽半音，比纯五度窄半音。',
  },
];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const Onboarding = () => {
  const navigate = useNavigate();
  const { user, setOnboardingCompleted } = useUserStore();
  const scope = user?.id ?? 'guest';
  const { playNote, stopCurrentNote, notice } = useAudioPlayer();
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [selection, setSelection] = useState<number | null>(null);
  const [answers] = useState(() => probes.map((p) => Math.floor(Math.random() * p.options.length)));
  const [heard, setHeard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [goal, choose] = useState(() => loadGoal(scope).minutes);
  const token = useRef(0);
  const q = probes[index];
  const correct = answers[index];
  const result = recommendation(score);
  useEffect(
    () => () => {
      token.current++;
      stopCurrentNote();
    },
    [stopCurrentNote],
  );
  async function listen() {
    if (busy) return;
    const id = ++token.current;
    setBusy(true);
    setError('');
    try {
      if (!(await playNote(getFrequency(q.low), 0.65))) throw new Error();
      await wait(820);
      if (id !== token.current) return;
      if (!(await playNote(getFrequency(q.low + q.offsets[correct]), 0.7))) throw new Error();
      await wait(720);
      if (id === token.current) setHeard(true);
    } catch {
      if (id === token.current) setError('声音未能播放。请检查设备音量后重试，或先进入学习中心。');
    } finally {
      if (id === token.current) setBusy(false);
    }
  }
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const fields = onboardingFields(score, goal);
      if (user) {
        const { error: failure } = await supabase
          .from('user_onboarding')
          .upsert(
            {
              user_id: user.id,
              onboarding_completed: true,
              onboarding_completed_at: new Date().toISOString(),
              ...fields,
            },
            { onConflict: 'user_id' },
          );
        if (failure) throw failure;
      }
      const stored = storeGoal(scope, { minutes: goal, skill: result.skill, score }, true);
      if (!stored && !user) throw new Error();
      setOnboardingCompleted();
      navigate('/learn', { replace: true });
    } catch {
      setError('暂时无法保存计划，请检查网络和浏览器存储。你的成绩还在，可以重试。');
      setBusy(false);
    }
  };
  return (
    <div className="placement-page">
      <div className="placement-top">
        <Brand />
        <Link to="/learn">
          <ArrowLeft size={16} />
          返回学习中心
        </Link>
      </div>
      <main className="placement-panel">
        {q ? (
          <>
            <div className="placement-tag">
              <span>
                <Headphones size={17} />
                听力小测
              </span>
              <b>
                {index + 1} / {probes.length}
              </b>
            </div>
            <div className="placement-steps">
              {probes.map((item, i) => (
                <i key={item.question} className={i <= index ? 'active' : ''} />
              ))}
            </div>
            <h1>{q.question}</h1>
            <p>{q.hint}</p>
            <button type="button" className="placement-play" onClick={listen} disabled={busy}>
              {busy ? (
                <Volume2 size={24} />
              ) : heard ? (
                <RefreshCw size={20} />
              ) : (
                <Play size={21} fill="currentColor" />
              )}
              {busy ? '正在播放…' : heard ? '再听一遍' : '播放两个音'}
            </button>
            {notice && <small className="block text-center my-2">{notice}</small>}
            <div className="placement-answers">
              {q.options.map((option, i) => (
                <button
                  key={option}
                  disabled={!heard || selection !== null || busy}
                  className={
                    selection !== null ? (i === correct ? 'correct' : i === selection ? 'wrong' : '') : ''
                  }
                  onClick={() => {
                    if (selection !== null || !heard || busy) return;
                    setSelection(i);
                    if (i === correct) setScore((n) => n + 1);
                  }}
                >
                  {option}
                </button>
              ))}
            </div>
            {selection !== null ? (
              <>
                <section className="placement-tip" role="status">
                  <b>{selection === correct ? '听对了。' : '答案是「' + q.options[correct] + '」。'}</b>{' '}
                  {q.explanation}
                </section>
                <button
                  className="solid-action"
                  onClick={() => {
                    token.current++;
                    stopCurrentNote();
                    setError('');
                    setBusy(false);
                    setIndex((i) => i + 1);
                    setHeard(false);
                    setSelection(null);
                  }}
                >
                  {index === 4 ? '查看推荐' : '下一题'} <ArrowRight size={18} />
                </button>
              </>
            ) : (
              <p className="placement-note">
                <CircleHelp size={15} />共 5 题，不限时。结果只用于推荐学习起点。
              </p>
            )}
          </>
        ) : (
          <>
            <div className="placement-tag">
              <span>
                <CheckCircle2 size={18} />
                测评完成
              </span>
              <b>{score} / 5 题正确</b>
            </div>
            <h1>从「{result.name}」开始</h1>
            <p>{result.message}</p>
            <h2>每天想练多久？</h2>
            <div className="goal-options">
              {[5, 10, 15].map((n) => (
                <button key={n} aria-pressed={goal === n} onClick={() => choose(n)}>
                  {n} 分钟<small>约 {n / 5} 项练习</small>
                </button>
              ))}
            </div>
            <button className="solid-action" onClick={submit} disabled={busy}>
              {busy ? '保存中…' : '查看今日计划'} <ArrowRight size={17} />
            </button>
            <p className="placement-note">
              {user ? '稍后可以在学习中心调整目标。' : '计划保存在此浏览器，随时可以调整。'}
            </p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </main>
    </div>
  );
};
