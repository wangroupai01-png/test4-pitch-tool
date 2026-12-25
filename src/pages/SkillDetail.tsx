import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  LockKeyhole,
  Mic2,
  Play,
  Headphones,
} from 'lucide-react';
import { canStudy } from '../features/training/plan';
import { useCurriculum } from '../features/training/useCurriculum';

export function SkillDetail() {
  const { skillId } = useParams();
  const { catalog, user, scores, localOnly, unlocked, goal, offline, syncError, refresh, refreshing } =
    useCurriculum();
  const skill = catalog.skills.find((s) => s.id === skillId);
  const lessons = catalog.lessons.filter((l) => l.skill_id === skillId);
  const prev = catalog.skills.find((s) => s.id === skill?.prerequisite_skill_id);
  const done = lessons.filter((l) => scores.has(l.id)).length;
  const canStart = skill && canStudy(skill, catalog, scores, goal, unlocked);
  return (
    <main className="studio-page skill-page">
      <Link to="/learn" className="skill-back">
        <ArrowLeft size={17} />
        返回学习中心
      </Link>
      {!skill || !lessons.length ? (
        <section className="skill-cover">
          <h1>{offline ? '课表暂时无法更新' : '未找到这组练习'}</h1>
          <p>可以试试刷新课表，或从学习中心选择课程。</p>
          <button className="ghost-action mt-4" onClick={refresh} disabled={refreshing}>
            {refreshing ? '刷新中…' : '刷新课表'}
          </button>
        </section>
      ) : (
        <>
          <section className="skill-cover">
            <div className="section-tag">
              <span>
                {skill.category === 'basic' ? '基础' : skill.category === 'advanced' ? '专业' : '进阶'}课程
              </span>
              <span>{lessons.length} 课</span>
            </div>
            <h1>{skill.name}</h1>
            <p>{skill.description}</p>
            <div className="skill-progress">
              <div className="course-meter">
                <i style={{ width: (100 * done) / lessons.length + '%' }} />
              </div>
              <b>
                {done}/{lessons.length} 课程
              </b>
            </div>
          </section>
          {!canStart && prev && (
            <aside className="studio-sync">
              先完成「{prev.name}」，再来练这一组。{' '}
              <Link className="font-bold underline" to={'/learn/skill/' + prev.id}>
                前往前置课程
              </Link>
            </aside>
          )}
          {(offline || syncError) && (
            <div className="studio-sync">
              {offline ? '使用内置课程，可继续练习。' : '暂时无法取得完整进度。'}
              <button onClick={refresh} disabled={refreshing}>
                刷新
              </button>
            </div>
          )}
          <div className="lesson-heading">
            <h2>课程目录</h2>
            <span>{user ? '通关后同步课程进度' : '在此浏览器保存进度'}</span>
          </div>
          {lessons.map((lesson, i) => {
            const score = scores.get(lesson.id);
            const open = canStart && (score != null || !i || scores.has(lessons[i - 1].id));
            const singing = lesson.lesson_type === 'sing';
            const body = (
              <>
                <span className="lesson-num">
                  {score != null ? <Check size={19} /> : open ? i + 1 : <LockKeyhole size={17} />}
                </span>
                <div className="lesson-info">
                  <h3>{lesson.name}</h3>
                  <p>
                    {singing ? <Mic2 size={14} /> : <Headphones size={14} />}
                    {singing ? '视唱练习' : '听音练习'}
                    {score != null
                      ? (localOnly.has(lesson.id) ? ' · 仅本机记录 ' : ' · 最高 ') + score + ' 分'
                      : open
                        ? user
                          ? ' · 首次通关 +' + lesson.xp_reward + ' XP'
                          : ''
                        : canStart
                          ? ' · 完成上一课解锁'
                          : ''}
                  </p>
                </div>
                {open && (
                  <span className="lesson-action">
                    {score != null ? (
                      <>
                        再练 <ChevronRight size={17} />
                      </>
                    ) : (
                      <>
                        开始 <Play size={14} fill="currentColor" />
                      </>
                    )}
                  </span>
                )}
              </>
            );
            return open ? (
              <Link
                className={'lesson-item ' + (score != null ? 'completed' : 'ready')}
                to={'/lesson/' + lesson.id}
                key={lesson.id}
              >
                {body}
              </Link>
            ) : (
              <div aria-disabled="true" key={lesson.id} className="lesson-item is-locked">
                {body}
              </div>
            );
          })}
          {done === lessons.length && (
            <Link className="solid-action mt-6" to="/learn">
              选择下一组课程 <ArrowRight size={17} />
            </Link>
          )}
        </>
      )}
    </main>
  );
}
