import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Ear,
  Flame,
  Headphones,
  Layers,
  Library,
  ListMusic,
  LockKeyhole,
  Mic2,
  Music2,
  NotebookTabs,
  Piano,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trophy,
  X,
} from 'lucide-react';
import { useChallengeProgress } from '../features/challenge30/useChallengeProgress';
import { getCompletedCount, getUnlockedDay } from '../features/challenge30/progress';
import { CHALLENGE_DAYS } from '../features/challenge30/content';
import { canStudy, planDay } from '../features/training/plan';
import { useCurriculum } from '../features/training/useCurriculum';
import { useAudioPlayer, warmKeyboard } from '../hooks/useAudioPlayer';
import { getFrequency, getMidiNoteName } from '../utils/musicTheory';
import { localDateKey } from '../utils/localDate';

const categories = [
  ['basic', '基础'],
  ['intermediate', '进阶'],
  ['advanced', '专业'],
] as const;
const icons = [
  Piano,
  Music2,
  Mic2,
  AudioLines,
  Timer,
  Headphones,
  Ear,
  Layers,
  Library,
  ListMusic,
  BookOpen,
  Mic2,
];
const week = ['一', '二', '三', '四', '五', '六', '日'];
const keys = [60, 62, 64, 65, 67, 69, 71, 72];
const sharps = [
  [1, 61],
  [2, 63],
  [4, 66],
  [5, 68],
  [6, 70],
];
const labels = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do'];

function Keyboard() {
  const { playNote, error, notice } = useAudioPlayer({ instantPreview: true });
  const [note, setNote] = useState<number>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function hit(midi: number) {
    setNote(midi);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(undefined), 1050);
    void playNote(getFrequency(midi), 0.9);
  }
  return (
    <div className="hero-instrument" onPointerEnter={warmKeyboard} onFocus={warmKeyboard}>
      <div className="instrument-plane">
        <div className="keyboard-face">
          <div className="instrument-controls" aria-hidden="true">
            <span className="key-dots">
              <i />
              <i />
              <i />
            </span>
            <span className="key-display">{note ? getMidiNoteName(note) : <AudioLines size={21} />}</span>
            <span className="key-dial" />
            <span className="key-dial" />
          </div>
          <div className="keybed" role="group" aria-label="试听键盘">
            {keys.map((key, i) => (
              <button
                key={key}
                aria-label={'试听 ' + getMidiNoteName(key)}
                className={'white-note ' + (note === key ? 'struck' : '')}
                onClick={() => hit(key)}
              >
                {labels[i]}
              </button>
            ))}
            {sharps.map(([pos, key]) => (
              <button
                key={key}
                style={{ left: pos * 12.5 + '%' }}
                aria-label={'试听 ' + getMidiNoteName(key)}
                className={'black-note ' + (note === key ? 'struck' : '')}
                onClick={() => hit(key)}
              />
            ))}
          </div>
        </div>
      </div>
      <span className="keyboard-guide" aria-live="polite">
        {error
          ? '播放失败，请重试'
          : note
            ? `正在试听 ${getMidiNoteName(note)}${notice ? ' · 基础音色' : ''}`
            : '点琴键，听一听'}
      </span>
    </div>
  );
}

function GoalDialog({
  minutes,
  save,
  close,
}: {
  minutes: number;
  save: (minutes: number) => Promise<void>;
  close: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const [draft, choose] = useState(minutes);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = panel.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog className="goal-modal" ref={panel} onCancel={close} aria-labelledby="select-goal">
      <button className="goal-close" aria-label="关闭" onClick={close}>
        <X size={19} />
      </button>
      <h2 id="select-goal">每天想练多久？</h2>
      <p>按每项约 5 分钟安排，做完可以继续。</p>
      <div className="goal-options">
        {[5, 10, 15].map((value) => (
          <button key={value} onClick={() => choose(value)} aria-pressed={draft === value}>
            {value} 分钟<small>{value / 5} 项训练</small>
          </button>
        ))}
      </div>
      {failed && <p role="alert">设置没保存成功，请检查网络或浏览器存储后重试。</p>}
      <button
        className="solid-action"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await save(draft);
            close();
          } catch {
            setFailed(true);
            setBusy(false);
          }
        }}
      >
        {busy ? '保存中…' : '应用到今日计划'}
      </button>
      <Link className="retake" to="/onboarding">
        重新测评起点 <ArrowRight size={15} />
      </Link>
    </dialog>
  );
}

export const Learn = () => {
  const {
    catalog,
    records,
    user,
    scores,
    localOnly,
    unlocked,
    due,
    today,
    goal,
    updateGoal,
    offline,
    syncError,
    refresh,
    refreshing,
  } = useCurriculum();
  const { progress } = useChallengeProgress();
  // Warm the next view after first paint, without blocking the study plan.
  useEffect(() => {
    if ('connection' in navigator && (navigator.connection as { saveData?: boolean })?.saveData) return;
    const warm = window.setTimeout(() => {
      void import('./LessonPage').catch(() => {});
    }, 500);
    return () => window.clearTimeout(warm);
  }, []);
  const [dialog, toggle] = useState(false);
  const [filter, setFilter] = useState('all');
  const day = getUnlockedDay(progress, localDateKey(today));
  const completed = getCompletedCount(progress);
  const didChallenge = !!progress.days[String(day)]?.completedAt;
  const plan = planDay(catalog, goal, records, scores, today, unlocked);
  const { primary, groups } = plan;
  const review = primary.type === 'review';
  const group = groups.find((s) => s.lessons.some((l) => l.id === primary.id));
  const activityDays = new Set(records.map((r) => localDateKey(new Date(r.at))));
  const dates = week.map((name, i) => {
    const date = new Date(today);
    date.setDate(date.getDate() - ((today.getDay() + 6) % 7) + i);
    return { name, day: date.getDate(), key: localDateKey(date) };
  });
  const weekDone = dates.filter((d) => activityDays.has(d.key)).length;
  const warm = goal.score != null;
  const fresh = !warm && !records.length && !scores.size;
  const showReport = plan.finished && !plan.placed && !review;
  const showTitle = showReport
    ? '今天的目标达成了'
    : review
      ? '再听一次，找回错音'
      : primary.id === 'single_note_1_l1'
        ? '从中央 C 开始'
        : primary.title;
  const description = showReport
    ? '本机已记录今天的训练。看看这周的进步，或再练一课。'
    : review
      ? primary.title + ' 有 ' + plan.mistakes[0].wrong.length + ' 道错题，集中练一次。'
      : primary.id === 'single_note_1_l1'
        ? '先听 Do 和 Re，再试着分辨它们。第一课不用读谱。'
        : (primary.type === 'retry' ? '巩固上次的难点' : '接着练习') + ' · ' + (group?.name || '听音与哼唱');
  const button = review
    ? '订正错音'
    : fresh
      ? '开始第一课'
      : primary.type === 'retry'
        ? '再练一遍'
        : '开始训练';
  return (
    <div className="studio-page">
      <div className="studio-title">
        <div>
          <h1>今日练耳</h1>
          <span>
            {today.getMonth() + 1} 月 {today.getDate()} 日 · 星期{week[(today.getDay() + 6) % 7]}
          </span>
        </div>
        <button className="ghost-action" onClick={() => toggle(true)}>
          <SlidersHorizontal size={16} />
          每天 {goal.minutes} 分钟
        </button>
      </div>
      {(syncError || offline) && (
        <div className="studio-sync" role="status">
          {offline ? '正在使用内置课程，可继续练习。' : '云端进度暂时无法更新，本机训练记录仍可查看。'}
          <button disabled={refreshing} onClick={refresh}>
            {refreshing ? '刷新中…' : '重试'}
          </button>
        </div>
      )}
      {localOnly.size > 0 && !syncError && (
        <div className="studio-sync">
          {localOnly.size} 课已在本机通过，云端尚未确认。
          <button disabled={refreshing} onClick={refresh}>
            刷新进度
          </button>
        </div>
      )}
      <section className="studio-hero" aria-labelledby="hero-title">
        <div className="hero-body">
          <div className="hero-label">
            <span className="hero-dot" />
            {showReport
              ? '今日已完成'
              : review
                ? '错音复练'
                : plan.placed || (warm && !records.length)
                  ? '测评推荐'
                  : '今日计划'}
            <i /> {Math.min(plan.target, plan.count)} / {plan.target} 项
          </div>
          <h2 id="hero-title">{showTitle}</h2>
          <p>{description}</p>
          <div className="hero-links">
            <Link className="hero-play" to={showReport ? '/notebook' : primary.url}>
              {showReport ? <BookOpenCheck size={19} /> : <Play size={18} fill="currentColor" />}
              {showReport ? '查看成长周报' : button}
            </Link>
            {showReport ? (
              <Link to={primary.url}>
                继续加练 <ChevronRight size={16} />
              </Link>
            ) : fresh ? (
              <Link to="/onboarding">
                测一测起点 <ChevronRight size={16} />
              </Link>
            ) : (
              <Link to="/notebook">
                我的错音本 <ChevronRight size={16} />
              </Link>
            )}
          </div>
        </div>
        <Keyboard />
      </section>
      <div className="studio-path" aria-label="今日训练安排">
        <Clock3 size={17} />
        <b>约 {goal.minutes} 分钟</b>
        {plan.completedToday.slice(0, plan.target).map((name, i) => (
          <span key={i + name} className="done-step">
            <CheckCircle2 size={15} />
            {name}
          </span>
        ))}
        {!plan.finished &&
          plan.tasks.map((t, i) => (
            <span key={t.id + t.type}>
              <ChevronRight size={14} />
              {i === 0 && <i />}
              {t.type === 'review' ? '错音复练' : t.title}
            </span>
          ))}
        <span className="scope-hint">{user ? '今日安排按本机记录更新' : '进度保存在此浏览器'}</span>
      </div>

      <div className="studio-columns">
        <section className="course-library">
          <div className="library-heading">
            <h2>系统课程</h2>
            <div role="group" aria-label="课程难度">
              {[['all', '全部'], ...categories].map(([key, name]) => (
                <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="course-grid">
            {groups.map((skill, idx) => {
              if (filter !== 'all' && skill.category !== filter) return null;
              const finished = skill.lessons.filter((l) => scores.has(l.id)).length;
              const prev = groups.find((g) => g.id === skill.prerequisite_skill_id);
              const active = canStudy(skill, catalog, scores, goal, unlocked);
              const Icon = icons[idx % icons.length];
              return (
                <Link
                  className={'course-tile tone-' + (idx % 4)}
                  key={skill.id}
                  to={'/learn/skill/' + skill.id}
                >
                  <div className="course-top">
                    <span className="course-icon">
                      <Icon size={23} />
                    </span>
                    <small>
                      {categories.find(([key]) => key === skill.category)?.[1]} · {skill.lessons.length} 课
                    </small>
                    {finished === skill.lessons.length ? (
                      <CheckCircle2 size={18} color="#18845f" />
                    ) : active ? (
                      <ChevronRight size={19} />
                    ) : (
                      <LockKeyhole size={16} />
                    )}
                  </div>
                  <h3>{skill.name}</h3>
                  <p>{skill.description.replace('La-Ti', 'La-Si')}</p>
                  {!active && prev ? (
                    <span className="course-foot">
                      <LockKeyhole size={13} />
                      建议先完成{prev.name}
                    </span>
                  ) : (
                    <div className="course-foot">
                      <div className="course-meter">
                        <i style={{ width: (100 * finished) / Math.max(1, skill.lessons.length) + '%' }} />
                      </div>
                      <span>
                        {finished}/{skill.lessons.length}
                      </span>
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
        <aside className="learning-aside">
          <div className="aside-card">
            <div className="aside-heading">
              <h2>本周练习</h2>
              <Link to="/notebook">
                周报 <ChevronRight size={14} />
              </Link>
            </div>
            <div className="week-row">
              {dates.map((d) => (
                <div key={d.key} className={d.key === localDateKey(today) ? 'is-today' : ''}>
                  <span>{d.name}</span>
                  {activityDays.has(d.key) ? (
                    <b className="is-done" aria-label="已练习">
                      <Check size={15} strokeWidth={3} />
                    </b>
                  ) : (
                    <b>{d.day}</b>
                  )}
                </div>
              ))}
            </div>
            <p className="week-hint">
              {weekDone ? '本周已练习 ' + weekDone + ' 天，保持节奏。' : '完成一节课，点亮今天。'}
            </p>
            <Link to="/notebook" className="aside-link">
              <NotebookTabs size={19} />
              错音本<b>{plan.debt ? plan.debt + ' 题待练' : '暂无错题'}</b>
              <ChevronRight size={16} />
            </Link>
            {user && (
              <Link to="/review" className="aside-link">
                <RotateCcw size={19} />
                复习中心<b>{due ? due + ' 课待复习' : '查看计划'}</b>
                <ChevronRight size={16} />
              </Link>
            )}
          </div>
          <Link to="/challenge-30" className="aside-card challenge-card">
            <span className="challenge-heading">
              <Flame size={20} />
              30 天音感挑战 <b>{completed}/30</b>
            </span>
            <h3>
              {completed === 30
                ? '30 天挑战已完成'
                : didChallenge
                  ? '今天已完成训练'
                  : '第 ' + day + ' 天 · ' + CHALLENGE_DAYS[day - 1].title}
            </h3>
            <p>{didChallenge ? '回看本次挑战与收藏' : CHALLENGE_DAYS[day - 1].goal}</p>
            <span className="challenge-cta">
              {completed === 30
                ? '查看成长报告'
                : didChallenge
                  ? '回顾今天'
                  : completed
                    ? '继续挑战'
                    : '开始挑战'}{' '}
              <ArrowRight size={16} />
            </span>
            <Trophy className="trophy" size={94} strokeWidth={1.45} aria-hidden="true" />
          </Link>
          <Link className="aside-card inline-card" to="/onboarding">
            <Sparkles size={20} />
            测一测起点
            <ChevronRight size={18} />
          </Link>
        </aside>
      </div>
      {dialog && (
        <GoalDialog
          minutes={goal.minutes}
          close={() => toggle(false)}
          save={(minutes) => updateGoal({ ...goal, minutes })}
        />
      )}
    </div>
  );
};
