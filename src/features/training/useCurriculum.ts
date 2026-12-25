import { useRef, useState, useEffect, useCallback } from 'react';
import { useUserStore } from '../../store/useUserStore';
import { supabase } from '../../lib/supabase';
import { refreshCatalog, useCatalog } from '../catalog';
import { useTraining } from './records';
import { bestScores, loadGoal, validGoal, storeGoal, type Goal } from './plan';
import { localDateKey } from '../../utils/localDate';

type Remote = {
  scope: string;
  scores: Map<string, number>;
  open: string[];
  due: number;
  failed: boolean;
  goal?: Goal;
};
export function useCurriculum() {
  const user = useUserStore((s) => s.user);
  const scope = user?.id ?? 'guest';
  const catalog = useCatalog();
  const records = useTraining(scope);
  const edits = useRef(0);
  const [remote, setRemote] = useState<Remote>();
  const [retry, setRetry] = useState(0);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [refreshing, setRefreshing] = useState(false);
  const [today, setToday] = useState(() => new Date());
  const key = localDateKey(today);
  useEffect(() => {
    const check = () => setToday((d) => (localDateKey(d) === localDateKey(new Date()) ? d : new Date()));
    const timer = window.setInterval(check, 30000);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, []);
  useEffect(() => {
    let stale = false;
    const initialEdits = edits.current;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    const getPublic = (force: boolean) =>
      refreshCatalog(force)
        .then(() => {
          if (!stale) setOffline(false);
        })
        .catch(() => {
          if (!stale) setOffline(true);
        });
    const onOffline = () => setOffline(true);
    const onOnline = () => setRetry((n) => n + 1);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const remoteData = async () => {
      if (scope === 'guest') return;
      const base: Remote = { scope, scores: new Map(), open: [], due: 0, failed: false };
      const query = (table: string, columns: string) =>
        supabase.from(table).select(columns).eq('user_id', scope);
      try {
        const [progress, onboarding, unlocks, reviews] = await Promise.all([
          query('user_lesson_progress', 'lesson_id,best_score,status').abortSignal(controller.signal),
          query('user_onboarding', 'daily_goal_minutes,recommended_skill,ability_test_score')
            .abortSignal(controller.signal)
            .maybeSingle(),
          query('user_skill_progress', 'skill_id,status').abortSignal(controller.signal),
          supabase
            .from('user_review_schedule')
            .select('lesson_id', { count: 'exact', head: true })
            .eq('user_id', scope)
            .lte('next_review_date', key)
            .abortSignal(controller.signal),
        ]);
        if (stale) return;
        base.failed = !!(progress.error || onboarding.error || unlocks.error || reviews.error);
        for (const row of (progress.data || []) as unknown as Array<{
          lesson_id: string;
          best_score: number;
          status: string;
        }>) {
          if (row.status === 'completed') base.scores.set(row.lesson_id, row.best_score);
        }
        base.open = ((unlocks.data || []) as unknown as Array<{ skill_id: string; status: string }>)
          .filter((r) => r.status !== 'locked')
          .map((r) => r.skill_id);
        base.due = reviews.count ?? 0;
        const prefs = onboarding.data as unknown as Record<string, unknown> | null;
        if (prefs && initialEdits === edits.current) {
          base.goal = {
            ...validGoal(prefs.daily_goal_minutes, prefs.recommended_skill, prefs.ability_test_score),
            assessedAt: loadGoal(scope).assessedAt,
          };
          storeGoal(scope, base.goal);
        }
      } catch {
        base.failed = true;
      }
      if (!stale)
        setRemote((previous) => {
          if (!base.failed || previous?.scope !== scope) return base;
          return {
            ...base,
            scores: new Map([...previous.scores, ...base.scores]),
            open: [...new Set([...previous.open, ...base.open])],
            goal: base.goal ?? previous.goal,
          };
        });
    };
    void Promise.all([getPublic(retry > 0), remoteData()]).finally(() => {
      clearTimeout(timeout);
      if (!stale) setRefreshing(false);
    });
    return () => {
      stale = true;
      clearTimeout(timeout);
      controller.abort();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [scope, retry, key]);
  const [edited, setEdited] = useState<{ scope: string; goal: Goal }>();
  const remoteInfo = remote?.scope === scope ? remote : undefined;
  const goal = edited?.scope === scope ? edited.goal : (remoteInfo?.goal ?? loadGoal(scope));
  const updateGoal = async (next: Goal) => {
    if (user) {
      const { error } = await supabase
        .from('user_onboarding')
        .upsert(
          {
            user_id: user.id,
            onboarding_completed: true,
            daily_goal_minutes: next.minutes,
            recommended_skill: next.skill,
          },
          { onConflict: 'user_id' },
        );
      if (error) throw error;
    }
    edits.current += 1;
    if (!storeGoal(scope, next) && !user) throw new Error('无法写入本机');
    setEdited({ scope, goal: next });
  };
  const refresh = useCallback(() => {
    setRefreshing(true);
    setRetry((n) => n + 1);
  }, []);
  const scores = bestScores(records);
  const localOnly = new Set<string>();
  if (user && remoteInfo) {
    for (const id of scores.keys()) if (!remoteInfo.scores.has(id)) localOnly.add(id);
    for (const [id, score] of remoteInfo.scores) scores.set(id, Math.max(score, scores.get(id) ?? 0));
  }
  return {
    catalog,
    records,
    scope,
    user,
    scores,
    localOnly,
    unlocked: remoteInfo?.open || [],
    due: remoteInfo?.due ?? 0,
    today,
    goal,
    updateGoal,
    offline,
    syncError: !!remoteInfo?.failed,
    refresh,
    refreshing,
  };
}
