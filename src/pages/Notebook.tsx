import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  Headphones,
  NotebookPen,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useUserStore } from '../store/useUserStore';
import { useTraining } from '../features/training/records';
import type { TrainingRecord } from '../features/training/records';

const dateKey = (at: number) => {
  const date = new Date(at);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};
const startOf = (daysAgo: number) => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - daysAgo);
  return date.getTime();
};
const summarize = (records: TrainingRecord[]) => {
  const total = records.reduce((sum, record) => sum + record.total, 0);
  const correct = records.reduce((sum, record) => sum + record.correct, 0);
  return {
    sessions: records.length,
    days: new Set(records.map((record) => dateKey(record.at))).size,
    total,
    accuracy: total ? Math.round((correct / total) * 100) : null,
  };
};
const destination = (record: TrainingRecord) =>
  record.skillId === 'challenge-30'
    ? `/challenge-30?day=${Number(record.lessonId.replace('challenge-30-', '')) || 1}`
    : `/lesson/${encodeURIComponent(record.lessonId)}`;

export const Notebook = () => {
  const user = useUserStore((state) => state.user);
  const scope = user?.id ?? 'guest';
  const records = useTraining(scope);
  const now = Date.now();
  const current = records.filter((record) => record.at >= startOf(6) && record.at <= now);
  const previous = records.filter((record) => record.at >= startOf(13) && record.at < startOf(6));
  const week = summarize(current);
  const last = summarize(previous);
  const latest = new Map<string, TrainingRecord>();
  records.forEach((record) => {
    if (record.skillId !== 'challenge-30' && !latest.has(record.lessonId))
      latest.set(record.lessonId, record);
  });
  const mistakes = [...latest.values()]
    .map((record) => ({ record, indices: record.wrong }))
    .filter((item) => item.indices.length > 0);
  const outstanding = mistakes.reduce((count, item) => count + item.indices.length, 0);
  const days = Array.from({ length: 7 }, (_, index) => {
    const at = startOf(6 - index);
    const items = current.filter((record) => dateKey(record.at) === dateKey(at));
    return { at, count: items.length, label: new Date(at).toLocaleDateString('zh-CN', { weekday: 'short' }) };
  });
  const max = Math.max(1, ...days.map((day) => day.count));
  return (
    <div className="min-h-screen bg-[#f5f3fc] text-[#201e39] pb-16">
      <header className="border-b border-[#e8e3f4] bg-white/90 px-5 py-4">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <Link to="/learn" aria-label="返回学习中心" className="rounded-xl border border-[#e8e3f4] p-2.5">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <span className="text-sm font-bold">错音本</span>
          <span className="ml-auto rounded-full bg-[#f2eefc] px-3 py-1 text-xs font-semibold text-[#6845e6]">
            {user ? '当前账号 · 本机记录' : '访客 · 本机记录'}
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 pt-9">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-[#6845e6]">把每次练习留下来</p>
            <h1 className="mt-3 text-3xl font-black sm:text-4xl">听见自己的积累</h1>
            <p className="mt-3 max-w-xl text-sm leading-7 text-[#77718d]">
              看看最近 7 天练了什么，把还没听准的题再练一遍。这里统计本机完成的课程、错音订正和 30 天挑战。
            </p>
          </div>
          <NotebookPen className="mt-2 hidden h-12 w-12 text-[#b5a3ef] sm:block" />
        </div>
        <div className="mt-7 grid grid-cols-3 gap-2 sm:gap-4">
          {[
            { label: '最近 7 天训练', value: week.sessions, unit: '次', icon: Headphones },
            { label: '有练习的日子', value: week.days, unit: '/ 7 天', icon: Check },
            { label: '待订正错题', value: outstanding, unit: '题', icon: Target },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-[#e8e3f4] bg-white p-3.5 sm:p-5">
              <item.icon className="h-5 w-5 text-[#6845e6]" />
              <p className="mt-4 text-2xl font-black sm:text-3xl">
                {item.value}
                <span className="ml-1 text-[10px] font-medium text-[#9992ad] sm:ml-2 sm:text-xs">
                  {item.unit}
                </span>
              </p>
              <p className="mt-2 text-xs text-[#77718d]">{item.label}</p>
            </div>
          ))}
        </div>
        <section className="mt-5 rounded-3xl border border-[#e8e3f4] bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">这一周的节奏</h2>
              <p className="mt-1 text-xs text-[#9189a4]">今天与此前 6 天，对比再前 7 天</p>
            </div>
            <span className="rounded-full bg-[#f5f2fc] px-3 py-1.5 text-xs font-medium text-[#6845e6]">
              {previous.length
                ? week.sessions === last.sessions
                  ? '训练次数与上个周期持平'
                  : `比上个周期${week.sessions > last.sessions ? '多' : '少'}练 ${Math.abs(week.sessions - last.sessions)} 次`
                : '上个周期暂无记录'}
            </span>
          </div>
          <div
            className="mt-7 grid h-32 grid-cols-7 gap-3"
            role="img"
            aria-label={days.map((day) => `${day.label} ${day.count}次`).join('，')}
          >
            {days.map((day) => (
              <div key={day.at} className="flex h-full flex-col items-center justify-end gap-2">
                <span className="text-xs font-bold text-[#77718d]">{day.count || '—'}</span>
                <div
                  className={`w-full max-w-12 rounded-t-lg ${day.count ? 'bg-[#8f74e9]' : 'bg-[#f1edf8]'}`}
                  style={{ height: `${day.count ? Math.max(10, (day.count / max) * 72) : 4}px` }}
                />
                <span className="text-[11px] text-[#9189a4]">{day.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-[#f0edf6] pt-5">
            <div>
              <p className="text-xs text-[#9189a4]">本周期作答正确率</p>
              <p className="mt-1 text-2xl font-black">
                {week.accuracy === null ? '暂无数据' : `${week.accuracy}%`}
              </p>
            </div>
            <div className="text-xs leading-6 text-[#77718d]">
              {week.accuracy !== null && last.accuracy !== null ? (
                <>
                  上个周期 {last.accuracy}% ·{' '}
                  {week.accuracy === last.accuracy
                    ? '与上个周期持平'
                    : `${week.accuracy > last.accuracy ? '高' : '低'} ${Math.abs(week.accuracy - last.accuracy)} 个百分点`}
                </>
              ) : (
                '积累两个周期的作答后，再比较变化。'
              )}
              <p className="text-[#a49db3]">题型与难度可能不同，正确率变化不等同于能力进步。</p>
            </div>
          </div>
        </section>
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.05fr]">
          <section>
            <div className="mb-4 flex items-center gap-2">
              <Target className="h-5 w-5 text-[#6845e6]" />
              <h2 className="font-bold">错音本</h2>
              <span className="ml-auto text-xs text-[#9189a4]">{mistakes.length} 组待订正</span>
            </div>
            {mistakes.length ? (
              <div className="space-y-3">
                {mistakes.map(({ record, indices }) => (
                  <Link
                    key={record.lessonId}
                    to={`/lesson/${encodeURIComponent(record.lessonId)}?mistakes=1`}
                    className="group block rounded-2xl border border-[#e8e3f4] bg-white p-5 transition hover:border-[#b8a4f5]"
                  >
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl bg-[#fff5ed] p-2.5 text-[#c3814f]">
                        <BookOpen className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold">{record.lessonName}</h3>
                        <p className="mt-1 text-xs text-[#9189a4]">{indices.length} 道题还需要再听一遍</p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-[#a491da]" />
                    </div>
                    <p className="mt-3 text-xs text-[#72688c]">
                      上次{record.review ? '订正' : '练习'}答对 {record.correct} / {record.total} 题
                      <span className="mx-2">·</span>
                      {new Date(record.at).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}
                    </p>
                    <p className="mt-4 text-xs font-semibold text-[#6845e6]">只练这组错题 →</p>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#dcd4ef] bg-white/60 px-6 py-9 text-center">
                <Check className="mx-auto h-7 w-7 text-[#a293c8]" />
                <h3 className="mt-3 text-sm font-bold">
                  {records.length ? '目前没有待订正的课程错题' : '从一次真实练习开始'}
                </h3>
                <p className="mt-2 text-xs leading-6 text-[#9189a4]">
                  {records.length
                    ? '课程中答错的题会留在这里，订正后自动移出。'
                    : '完成一节课程后，这里会留下你的训练记录和需要再练的题。'}
                </p>
                <Link
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6845e6]"
                  to="/learn"
                >
                  去选一节课
                  <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            )}
          </section>
          <section>
            <div className="mb-4 flex items-center gap-2">
              <Clock3 className="h-5 w-5 text-[#6845e6]" />
              <h2 className="font-bold">最近的练习</h2>
              <span className="ml-auto text-xs text-[#9189a4]">保留本机历史</span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#e8e3f4] bg-white">
              {records.length ? (
                records.slice(0, 20).map((record, index) => (
                  <Link
                    key={`${record.lessonId}-${record.at}-${index}`}
                    to={destination(record)}
                    className="flex items-center gap-3 border-b border-[#f2eef8] px-5 py-4 last:border-0 hover:bg-[#fcfbff]"
                  >
                    <div
                      className={`rounded-xl p-2.5 ${record.review ? 'bg-[#eef6f2] text-[#64927d]' : 'bg-[#f2eefc] text-[#8c73cb]'}`}
                    >
                      {record.review ? <Target className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{record.lessonName}</p>
                      <p className="mt-1 text-[11px] text-[#a49db3]">
                        {new Date(record.at).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}{' '}
                        ·{' '}
                        {record.skillId === 'challenge-30'
                          ? '30 天训练'
                          : record.review
                            ? '错题重练'
                            : '课程练习'}{' '}
                        · {record.correct}/{record.total} 答对
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#6845e6]">
                      {record.score}
                      <span className="ml-0.5 text-[10px] text-[#a49db3]">分</span>
                    </span>
                  </Link>
                ))
              ) : (
                <div className="px-7 py-14 text-center">
                  <TrendingUp className="mx-auto h-7 w-7 text-[#c1b3dd]" />
                  <p className="mt-3 text-sm text-[#9189a4]">还没有记录，不急，先练一次。</p>
                </div>
              )}
            </div>
            {records.length > 20 && (
              <p className="mt-3 text-center text-xs text-[#a49db3]">
                当前展示最近 20 次，历史仍保留在本机。
              </p>
            )}
          </section>
        </div>
        <aside className="mt-8 flex gap-3 rounded-2xl border border-[#e8e3f4] bg-white/70 p-5 text-xs leading-6 text-[#8b829f]">
          <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-[#a18bcf]" />
          <div>
            <p className="font-semibold text-[#77718d]">记录保存在这台设备的当前浏览器中</p>
            <p>
              {user
                ? '当前登录账号与访客、其他账号分开保存。登录不会把本机记录自动同步到云端。'
                : '访客记录留在本机。登录后显示该账号的独立记录，访客历史仍然保留。'}{' '}
              清除网站数据或更换设备后不会自动恢复。
            </p>
            <Link
              to="/challenge-30"
              className="mt-1 inline-flex items-center gap-1 font-medium text-[#6845e6]"
            >
              <CircleHelp className="h-3 w-3" />
              30 天挑战支持手动导出与导入备份
            </Link>
          </div>
        </aside>
      </main>
    </div>
  );
};
