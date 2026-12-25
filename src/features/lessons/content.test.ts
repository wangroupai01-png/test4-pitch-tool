import { describe, expect, it } from 'vitest';
import snapshot from '../../../backups/public-content-2026-09-15.json';
import { adaptLesson, adaptQuestion, scoreSingingSamples, shuffleChoices } from './content';
import type { LessonContent } from './content';

describe('historical curriculum compatibility', () => {
  it('adapts all 51 lessons and 307 questions without editing the source snapshot', () => {
    const original = JSON.stringify(snapshot);
    const lessons = snapshot.tables.lessons.map(lesson => adaptLesson(lesson as unknown as LessonContent));
    expect(lessons).toHaveLength(51);
    expect(lessons.flatMap(lesson => lesson.content.questions)).toHaveLength(307);
    expect(JSON.stringify(snapshot)).toBe(original);
  });
  it('supports both basic and seventh chords with real labels and a selectable answer', () => {
    for (const type of ['chord', 'chord_identify']) {
      const question = adaptQuestion({ type, rootMidi: 60, chordType: 'maj7', options: ['大七和弦', '小七和弦'] }, false);
      expect(question.correctValue).toBe('大七和弦');
      expect(question.choices[0].label).toBe('大七和弦');
    }
  });
  it('makes the historical missing F3 answer selectable and preserves its target', () => {
    const question = adaptQuestion({ type: 'identify', targetMidi: 53, options: [48, 50, 52, 55] }, false);
    expect(question.choices).toContainEqual({ value: '53', label: 'F3' });
    expect(question.targetMidi).toBe(53);
  });
  it('keeps the melody answer fixed when its choices move', () => {
    const question = adaptQuestion({ type: 'melody', notes: [60, 62, 64], options: [['C', 'D', 'E'], ['C', 'E', 'G'], ['D', 'E', 'F']] }, false, () => 0);
    expect(question.correctValue).toBe('C-D-E');
    expect(question.choices[0].value).not.toBe(question.correctValue);
    expect(question.choices.some(choice => choice.value === question.correctValue)).toBe(true);
  });
  it('uses every existing singing-sequence note instead of an undefined single target', () => {
    const question = adaptQuestion({ type: 'sing_sequence', notes: [60, 64, 67] }, true);
    expect(question.singingTargets).toEqual([60, 64, 67]);
  });
  it('rejects malformed lesson content before rendering NaN or an empty exercise', () => {
    expect(() => adaptQuestion({ type: 'sing_sequence', notes: [] }, true)).toThrow();
    expect(() => adaptQuestion({ type: 'identify', targetMidi: Number.NaN }, false)).toThrow();
    expect(() => adaptLesson({ id: 'empty', content: { questions: [] } } as unknown as LessonContent)).toThrow();
  });
  it('does not mutate shuffled options', () => {
    const input = [1, 2, 3];
    expect(shuffleChoices(input, () => 0)).not.toEqual(input);
    expect(input).toEqual([1, 2, 3]);
  });
});

describe('singing assessment', () => {
  it('honors cents tolerance and includes silence and incorrect samples', () => {
    expect(scoreSingingSamples([60.2, 60.1, 60.3], 60, 25)).toBeCloseTo(2 / 3);
    expect(scoreSingingSamples([60, null, 62, null], 60, 35)).toBe(0.25);
    expect(scoreSingingSamples([], 60, 50)).toBe(0);
  });
});
