import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Trophy,
  CalendarDays,
  Users,
  ArrowRight,
  Crown,
  Medal,
  Zap,
  Headphones,
  Mic,
  AudioLines,
  Shuffle,
  Check,
} from 'lucide-react';
import { Leaderboard } from '../components/game/Leaderboard';
import { useUserStore } from '../store/useUserStore';
import { LoginPrompt } from '../components/auth/LoginPrompt';

const dailyModes = [
  { type: '自由挑战', description: '10题随机听辨、音程或跟唱', icon: Shuffle },
  { type: '听音辨位', description: '10题单音识别，慢慢找到声音的位置', icon: Headphones },
  { type: '哼唱挑战', description: '5个目标音，需要麦克风', icon: Mic },
  { type: '音程识别', description: '10题基础音程，听清两个音的距离', icon: AudioLines },
  { type: '混合挑战', description: '5题听辨 + 5题跟唱', icon: AudioLines },
  { type: '极速挑战', description: '8题单音识别，限时30秒', icon: Zap },
  { type: '高难挑战', description: '15题，尝试更宽的音域', icon: Headphones },
];

export const Compete = () => {
  const navigate = useNavigate();
  const { isGuest } = useUserStore();
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const day = new Date().getDay();
  const daily = dailyModes[day];
  const showRanking = () => {
    if (isGuest) setShowLoginPrompt(true);
    else setShowLeaderboard(true);
  };
  const entries = [
    {
      title: '排行榜',
      description: '查看全服玩家排名',
      detail: '听音辨位与哼唱闯关，分别记录你的最好表现。',
      icon: Crown,
      action: showRanking,
      tag: '练习成绩',
      color: 'bg-[#eee8ff] text-[#6845e6]',
    },
    {
      title: '成长等级',
      description: '累计XP，记录学习的脚步',
      detail: '从每一次练习出发，看看自己已经走了多远。',
      icon: Medal,
      action: () => navigate('/league'),
      tag: '长期进步',
      color: 'bg-[#e4f5ee] text-[#2b8666]',
    },
    {
      title: '好友PK',
      description: '添加好友，互相挑战',
      detail: '用同一组题目切磋听力，完成后再看彼此的成绩。',
      icon: Users,
      action: () => navigate('/friends'),
      tag: '一起练习',
      color: 'bg-[#edf1fc] text-[#6a7bb1]',
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 pb-28 pt-7 text-[#201e39] sm:px-7 sm:pt-10">
      <div className="mb-7 flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-[#6845e6]">
        <Trophy size={17} /> MELODY CHALLENGE
      </div>
      <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">竞技场</h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-[#77738b]">
            把平时的练习带进一次小挑战，听见自己的进步。
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-2 text-xs text-[#77738b]">
          <Check size={15} className="text-emerald-600" /> 游客也能体验每日挑战
        </span>
      </header>
      <section className="relative mb-8 overflow-hidden rounded-[28px] bg-[#201e39] px-6 py-7 text-white sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[#6845e6]/30 blur-3xl" />
        <div className="relative">
          <div className="mb-7 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#c5b9ee]">
              <CalendarDays size={16} /> 每日挑战
            </span>
            <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs text-[#d6d0e8]">
              {new Date().toLocaleDateString('zh-CN', { weekday: 'long' })}
            </span>
          </div>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-3 flex items-center gap-3">
                <span className="rounded-xl bg-white/10 p-2.5 text-[#b6edda]">
                  <daily.icon size={24} strokeWidth={1.8} />
                </span>
                <h2 className="text-2xl font-semibold sm:text-3xl">{daily.type}</h2>
              </div>
              <p className="text-sm leading-7 text-[#c7c3d6]">{daily.description}</p>
              <p className="mt-4 text-xs text-[#b6edda]">
                {isGuest
                  ? '登录后可保存成绩，领取每日首次完成的50 XP'
                  : '每日首次完成 +50 XP，同一天可反复练习'}
              </p>
            </div>
            <button
              onClick={() => navigate('/daily-challenge')}
              className="inline-flex shrink-0 items-center justify-center gap-3 self-start rounded-xl bg-[#b6edda] px-6 py-3.5 text-sm font-bold text-[#201e39] transition hover:bg-[#cbf6e5] focus-visible:ring-4 focus-visible:ring-[#6845e6] sm:self-center"
            >
              开始挑战 <ArrowRight size={17} />
            </button>
          </div>
          <div className="mt-7 flex flex-wrap gap-2 border-t border-white/10 pt-5" aria-label="一周挑战轮换">
            {['日', '一', '二', '三', '四', '五', '六'].map((label, index) => (
              <span
                key={label}
                title={dailyModes[index].type}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] ${index === day ? 'bg-[#6845e6] font-semibold text-white' : 'bg-white/5 text-[#9991af]'}`}
              >
                周{label}
                {index === day ? ' · 今天' : ''}
              </span>
            ))}
          </div>
        </div>
      </section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold">看看成长，也和朋友切磋</h2>
        <span className="text-xs text-[#9993aa]">按自己的节奏</span>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {entries.map((entry) => (
          <button
            key={entry.title}
            onClick={entry.action}
            className="group flex min-h-[245px] flex-col rounded-[24px] border border-[#e8e5ef] bg-white p-6 text-left transition hover:-translate-y-1 hover:border-[#c5b8ef] hover:shadow-[0_12px_30px_-18px_#6845e650] focus-visible:ring-2 focus-visible:ring-[#6845e6]"
          >
            <div className="mb-6 flex w-full items-center justify-between">
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${entry.color}`}>
                <entry.icon size={23} strokeWidth={1.8} />
              </span>
              <span className="text-[11px] font-medium text-[#aaa2b9]">{entry.tag}</span>
            </div>
            <h3 className="text-xl font-semibold">{entry.title}</h3>
            <p className="mt-3 text-sm font-medium text-[#77718c]">{entry.description}</p>
            <p className="mt-2 flex-1 text-xs leading-6 text-[#9a92aa]">{entry.detail}</p>
            <span className="mt-5 flex items-center gap-2 text-xs font-semibold text-[#6845e6]">
              {isGuest ? '登录后查看' : '进入查看'}
              <ArrowRight size={15} className="transition group-hover:translate-x-1" />
            </span>
          </button>
        ))}
      </div>
      <Leaderboard isOpen={showLeaderboard} onClose={() => setShowLeaderboard(false)} />
      <LoginPrompt isOpen={showLoginPrompt} onClose={() => setShowLoginPrompt(false)} trigger="leaderboard" />
    </div>
  );
};
