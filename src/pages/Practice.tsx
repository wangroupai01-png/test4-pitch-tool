import { Link } from 'react-router-dom';
import { ArrowRight, AudioLines, Headphones, Mic, Waves, Check } from 'lucide-react';

const modes = [
  {
    path: '/quiz',
    title: '听音辨位',
    tag: '听觉训练',
    description: '听一个音，在键盘上找到它。由浅入深地熟悉音高。',
    icon: Headphones,
    number: '01',
    background: 'bg-[#ece7ff]',
    color: 'text-[#6845e6]',
  },
  {
    path: '/sing',
    title: '哼唱闯关',
    tag: '音准训练',
    description: '跟着示范轻轻哼唱，实时提示偏高、偏低与保持。',
    icon: Mic,
    number: '02',
    background: 'bg-[#e3f5ee]',
    color: 'text-[#248263]',
  },
  {
    path: '/free',
    title: '自由哼唱',
    tag: '探索与录音',
    description: '找到舒服的音域，录下自己的声音，听见每一点进步。',
    icon: Waves,
    number: '03',
    background: 'bg-[#fff0df]',
    color: 'text-[#a97435]',
  },
];

export const Practice = () => (
  <div className="mx-auto max-w-5xl px-4 pb-28 pt-7 text-[#201e39] sm:px-7 sm:pt-10">
    <div className="mb-7 flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-[#6845e6]">
      <AudioLines size={17} /> MELODY PRACTICE
    </div>
    <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">练习场</h1>
        <p className="mt-3 max-w-xl text-sm leading-7 text-[#77738b]">
          给耳朵一点时间，也给自己一点耐心。选择今天想练习的能力。
        </p>
      </div>
      <span className="flex shrink-0 items-center gap-2 text-xs text-[#77738b]">
        <Check size={15} className="text-emerald-600" /> 游客也能开始练习
      </span>
    </header>
    <section className="relative mb-8 overflow-hidden rounded-[28px] bg-[#201e39] px-6 py-7 text-white sm:px-9 sm:py-9">
      <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[#6845e6]/30 blur-3xl" />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-3 text-[11px] font-bold tracking-[0.16em] text-[#b6edda]">推荐起点 · 约 2 分钟</p>
          <h2 className="text-2xl font-bold sm:text-3xl">先认识三个声音</h2>
          <p className="mt-3 max-w-lg text-sm leading-7 text-[#c7c3d6]">
            从 C、D、E 三个白键开始。先听参考音，再慢慢作答，第一次也能找到方法。
          </p>
          <div className="mt-4 flex gap-5 text-xs text-[#c7c3d6]">
            <span>不限时</span>
            <span>不需要麦克风</span>
            <span>随时重听</span>
          </div>
        </div>
        <Link
          to="/quiz?guide=beginner"
          className="inline-flex shrink-0 items-center justify-center gap-3 self-start rounded-xl bg-[#b6edda] px-5 py-3.5 text-sm font-bold text-[#201e39] transition hover:bg-[#cbf6e5] sm:self-center"
        >
          开始新手练习 <ArrowRight size={17} />
        </Link>
      </div>
    </section>
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-base font-bold">按你的节奏练习</h2>
      <span className="text-xs text-[#9993aa]">每次专注一件事</span>
    </div>
    <div className="grid gap-4 md:grid-cols-3">
      {modes.map((mode) => (
        <Link
          key={mode.path}
          to={mode.path}
          className="group flex min-h-[255px] flex-col rounded-[24px] border border-[#e8e5ef] bg-white p-6 transition hover:-translate-y-1 hover:border-[#c5b8ef] hover:shadow-[0_12px_30px_-18px_#6845e650]"
        >
          <div className="mb-7 flex items-center justify-between">
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-2xl ${mode.background} ${mode.color}`}
            >
              <mode.icon size={23} strokeWidth={1.8} />
            </span>
            <span className="text-xs font-medium text-[#b0aabe]">{mode.number}</span>
          </div>
          <div className="mb-2 text-[11px] font-bold tracking-wide text-[#9993aa]">{mode.tag}</div>
          <h3 className="text-xl font-bold">{mode.title}</h3>
          <p className="mt-3 flex-1 text-sm leading-7 text-[#827b94]">{mode.description}</p>
          <span className="mt-6 flex items-center gap-2 text-xs font-bold text-[#6845e6]">
            进入练习 <ArrowRight size={15} className="transition group-hover:translate-x-1" />
          </span>
        </Link>
      ))}
    </div>
    <p className="mt-7 flex items-start gap-2 text-xs leading-6 text-[#938ca3]">
      <Headphones size={15} className="mt-1 shrink-0" />{' '}
      哼唱时推荐戴耳机，让麦克风更清楚地听见你。先试音，再正式挑战。
    </p>
  </div>
);
