import { describe, expect, it } from 'vitest';
import snapshot from '../../../backups/public-content-2026-09-15.json';
import { enrichLesson } from './enrich';
import { adaptQuestion } from './content';
import type { LessonContent } from './content';

const lessons = snapshot.tables.lessons as unknown as LessonContent[];
const upgradedIds = [
  'single_note_1_l1',
  'chord_l1',
  'chord_l2',
  'seventh_chords_1',
  'seventh_chords_2',
  'seventh_chords_3',
];

describe('curriculum enrichment', () => {
  it('gives all 51 lessons targeted theory while preserving the 34 originally missing and the source snapshot', () => {
    const original = JSON.stringify(snapshot);
    expect(lessons.filter((lesson) => !lesson.content.theory)).toHaveLength(34);
    for (const lesson of lessons) {
      const enriched = enrichLesson(lesson);
      if (!lesson.content.theory) {
        expect(enriched.content.theory?.content.length).toBeGreaterThan(100);
        expect(enriched.content.theory?.keyPoints?.length).toBeGreaterThan(1);
      }
      if (lesson.content.theory && lesson.id !== 'single_note_1_l1')
        expect(enriched.content.theory?.content).toContain(lesson.content.theory.content);
    }
    expect(JSON.stringify(snapshot)).toBe(original);
  });
  it('is idempotent and keeps the exact meaning of every question index across runs', () => {
    for (const lesson of lessons) {
      expect(enrichLesson(lesson)).toEqual(enrichLesson(lesson));
      const enriched = enrichLesson(lesson);
      expect(enrichLesson(enriched)).toEqual(enriched);
    }
  });
  it('adds two unscored guided exercises and balanced independent questions to all six constant-answer courses', () => {
    const counts = [6, 8, 8, 12, 12, 12];
    upgradedIds.forEach((id, index) => {
      const lesson = enrichLesson(lessons.find((item) => item.id === id)!);
      expect(lesson.content.theory?.guidedPractice).toHaveLength(2);
      expect(lesson.content.questions).toHaveLength(counts[index]);
      const answers = lesson.content.questions.map((question) => adaptQuestion(question, false).correctValue);
      const maxSameAnswer = Math.max(
        ...[...new Set(answers)].map((answer) => answers.filter((value) => value === answer).length),
      );
      expect(maxSameAnswer / answers.length).toBeLessThan(lesson.content.passThreshold);
    });
  });
  it('leaves existing melodies and singing sequences untouched and creates no new sequence exercises', () => {
    const sequenceTypes = ['melody', 'sing_sequence'];
    for (const lesson of lessons) {
      const before = lesson.content.questions.filter((question) => sequenceTypes.includes(question.type));
      const after = enrichLesson(lesson).content.questions.filter((question) =>
        sequenceTypes.includes(question.type),
      );
      expect(after).toEqual(before);
    }
  });
  it('teaches sixths, sevenths, tritones and first chords with their actual distinguishing structure', () => {
    for (const [id, expected] of [
      ['interval_adv_l1', '8个半音'],
      ['interval_adv_l2', '11个半音'],
      ['interval_adv_l3', '6个半音'],
      ['chord_l1', '0、4、7'],
      ['chord_l2', '升高一个半音'],
    ]) {
      expect(enrichLesson(lessons.find((lesson) => lesson.id === id)!).content.theory?.content).toContain(
        expected,
      );
    }
  });
});

describe('sound-only interval choices', () => {
  it('removes enharmonic distractors while retaining the original correct label and question count', () => {
    const lesson = lessons.find((item) => item.id === 'complex_intervals_1')!;
    const enriched = enrichLesson(lesson);
    expect(enriched.content.questions).toHaveLength(lesson.content.questions.length);
    expect(enriched.content.questions[0].options).not.toContain('小三度');
    expect(enriched.content.questions[0].options).toContain('增二度');
    expect(enriched.content.questions[1].options).not.toContain('增四度');
    expect(enriched.content.questions[1].options).toContain('减五度');
  });
  it('keeps the first lesson short, with two reference sounds and no distracting octave or MIDI terminology', () => {
    const first = enrichLesson(lessons.find((item) => item.id === 'single_note_1_l1')!);
    expect(first.content.theory?.compact).toBe(true);
    expect(first.content.theory?.audioExamples?.map((example) => example.midi)).toEqual([60, 62]);
    expect(first.content.theory?.content.length).toBeLessThan(100);
    expect(first.content.theory?.content).not.toMatch(/中正|MIDI|正中|C3|C5/);
  });
});

it('keeps every enriched question in the 51-course bank adaptable without changing the backup', () => {
  let count = 0;
  for (const raw of lessons) {
    const lesson = enrichLesson(raw);
    for (const question of lesson.content.questions) {
      const adapted = adaptQuestion(question, lesson.lesson_type === 'sing');
      expect(
        lesson.lesson_type === 'sing' ? adapted.singingTargets.length : adapted.choices.length,
      ).toBeGreaterThan(0);
      count++;
    }
  }
  expect(count).toBe(336);
});
