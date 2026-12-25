import { useSyncExternalStore } from 'react';
import { tables } from '../../backups/public-content-2026-09-15.json';
import { supabase } from '../lib/supabase';
import type { LessonContent } from './lessons/content';

export type Skill = (typeof tables.skills)[number];
export interface Catalog {
  skills: Skill[];
  lessons: LessonContent[];
}

function ordered(skills: Skill[], lessons: LessonContent[]): Catalog {
  return {
    skills: [...skills].sort((a, b) => a.sort_order - b.sort_order),
    lessons: [...lessons].sort((a, b) => a.lesson_order - b.lesson_order),
  };
}

// The public lessons ship with the app. No account data is ever bundled or cached here.
let catalog = ordered(tables.skills, tables.lessons as unknown as LessonContent[]);
let updated = 0;
let pending: Promise<void> | undefined;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const getCatalog = () => catalog;
export const useCatalog = () => useSyncExternalStore(subscribe, getCatalog);

export function refreshCatalog(force = false): Promise<void> {
  if (pending) return pending;
  if (!force && Date.now() - updated < 15 * 60_000) return Promise.resolve();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  pending = Promise.all([
    supabase.from('skills').select('*').order('sort_order').abortSignal(controller.signal),
    supabase.from('lessons').select('*').order('lesson_order').abortSignal(controller.signal),
  ])
    .then(([skills, lessons]) => {
      if (
        skills.error ||
        lessons.error ||
        !skills.data?.length ||
        !lessons.data?.length ||
        !lessons.data.every(
          (l) => l.content?.questions?.length && skills.data.some((s) => s.id === l.skill_id),
        )
      ) {
        throw new Error('课表暂时无法更新');
      }
      catalog = ordered(skills.data, lessons.data);
      updated = Date.now();
      listeners.forEach((fn) => fn());
    })
    .finally(() => {
      clearTimeout(timeout);
      pending = undefined;
    });
  return pending;
}

export async function getPublicLesson(id: string, signal: AbortSignal): Promise<LessonContent | null> {
  signal.throwIfAborted();
  const known = catalog.lessons.find((item) => item.id === id);
  if (known) return known;
  const { data, error } = await supabase
    .from('lessons')
    .select('*')
    .eq('id', id)
    .abortSignal(signal)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export function nextLessonId(id: string): string | null {
  const current = catalog.lessons.find((item) => item.id === id);
  if (!current) return null;
  return (
    catalog.lessons.find((l) => l.skill_id === current.skill_id && l.lesson_order > current.lesson_order)
      ?.id ?? null
  );
}
