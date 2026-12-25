import { describe, expect, it } from 'vitest';
import snapshot from '../../../backups/public-content-2026-09-15.json';
import {
  adaptLesson,
  adaptQuestion,
  scoreSingingSamples,
  shuffleChoices,
  diagnoseSingingSamples,
  questionAudioSteps,
} from './content';
import type { LessonContent } from './content';

describe('historical curriculum compatibility', () => {
  it('adapts all 51 lessons and 307 questions without editing the source snapshot', () => {
    const original = JSON.stringify(snapshot);
    const lessons = snapshot.tables.lessons.map((lesson) => adaptLesson(lesson as unknown as LessonContent));
    expect(lessons).toHaveLength(51);
    expect(lessons.flatMap((lesson) => lesson.content.questions)).toHaveLength(307);
    expect(JSON.stringify(snapshot)).toBe(original);
  });
  it('supports both basic and seventh chords with real labels and a selectable answer', () => {
    for (const type of ['chord', 'chord_identify']) {
      const question = adaptQuestion(
        { type, rootMidi: 60, chordType: 'maj7', options: ['大七和弦', '小七和弦'] },
        false,
      );
      expect(question.correctValue).toBe('大七和弦');
      expect(question.choices).toContainEqual({ value: '大七和弦', label: '大七和弦' });
    }
  });
  it('makes the historical missing F3 answer selectable and preserves its target', () => {
    const question = adaptQuestion({ type: 'identify', targetMidi: 53, options: [48, 50, 52, 55] }, false);
    expect(question.choices).toContainEqual({ value: '53', label: 'F3' });
    expect(question.targetMidi).toBe(53);
  });
  it('keeps the melody answer fixed when its choices move', () => {
    const question = adaptQuestion(
      {
        type: 'melody',
        notes: [60, 62, 64],
        options: [
          ['C', 'D', 'E'],
          ['C', 'E', 'G'],
          ['D', 'E', 'F'],
        ],
      },
      false,
      () => 0,
    );
    expect(question.correctValue).toBe('C-D-E');
    expect(question.choices[0].value).not.toBe(question.correctValue);
    expect(question.choices.some((choice) => choice.value === question.correctValue)).toBe(true);
  });
  it('uses every existing singing-sequence note instead of an undefined single target', () => {
    const question = adaptQuestion({ type: 'sing_sequence', notes: [60, 64, 67] }, true);
    expect(question.singingTargets).toEqual([60, 64, 67]);
  });
  it('rejects malformed lesson content before rendering NaN or an empty exercise', () => {
    expect(() => adaptQuestion({ type: 'sing_sequence', notes: [] }, true)).toThrow();
    expect(() => adaptQuestion({ type: 'identify', targetMidi: Number.NaN }, false)).toThrow();
    expect(() =>
      adaptLesson({ id: 'empty', content: { questions: [] } } as unknown as LessonContent),
    ).toThrow();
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

describe('portfolio singing standards', () => {
  it('inherits all 21 advanced-pitch tolerances from their lessons', () => {
    const advanced = snapshot.tables.lessons.filter((lesson) => lesson.skill_id === 'pitch_advanced');
    expect(advanced.reduce((total, lesson) => total + lesson.content.questions.length, 0)).toBe(21);
    for (const raw of advanced) {
      const lesson = adaptLesson(raw as unknown as LessonContent);
      expect(
        lesson.content.questions.every(
          (question) => question.tolerance === (raw.content as { tolerance?: number }).tolerance,
        ),
      ).toBe(true);
    }
  });
  it('gives explicit question tolerances priority over a lesson standard', () => {
    const raw = snapshot.tables.lessons.find(
      (lesson) => lesson.id === 'pitch_adv_l3',
    ) as unknown as LessonContent;
    const lesson = adaptLesson({
      ...raw,
      content: { ...raw.content, questions: [{ type: 'sing', targetMidi: 60, tolerance: 25 }] },
    });
    expect(lesson.content.questions[0].tolerance).toBe(25);
  });
});

describe('actionable note feedback', () => {
  it('distinguishes high, low and absent voice with a hit rate', () => {
    expect(diagnoseSingingSamples([61, 61, 61], 60, 30)).toMatchObject({
      status: 'high',
      medianCents: 100,
      hitRate: 0,
      voicedRate: 1,
    });
    expect(diagnoseSingingSamples([59, 59, null], 60, 30)).toMatchObject({
      status: 'low',
      medianCents: -100,
    });
    expect(diagnoseSingingSamples([null, null, null], 60, 30)).toMatchObject({
      status: 'silence',
      medianCents: null,
      hitRate: 0,
    });
  });
  it('replays both the actual question and an existing wrong option', () => {
    const note = adaptQuestion({ type: 'identify', targetMidi: 60, options: [60, 62] }, false);
    expect(questionAudioSteps(note)).toEqual([[60]]);
    expect(questionAudioSteps(note, '62')).toEqual([[62]]);
    const interval = adaptQuestion(
      {
        type: 'interval',
        baseMidi: 60,
        intervalSemitones: 4,
        answer: '大三度',
        options: ['大三度', '纯五度'],
      },
      false,
    );
    expect(questionAudioSteps(interval, '纯五度')).toEqual([[60], [67]]);
  });
});

it('respects explicit octave labels when replaying a wrong melody choice', () => {
  const question = adaptQuestion(
    {
      type: 'melody',
      notes: [72, 67, 64, 60],
      options: [
        ['C5', 'G', 'E', 'C'],
        ['B', 'G', 'E', 'C'],
      ],
    },
    false,
  );
  expect(questionAudioSteps(question, 'B-G-E-C')).toEqual([[71], [67], [64], [60]]);
});

it('randomizes independent note questions while retaining their original indices', () => {
  const raw = snapshot.tables.lessons.find(
    (lesson) => lesson.id === 'single_note_1_l5',
  ) as unknown as LessonContent;
  const first = adaptLesson(raw, () => 0);
  const second = adaptLesson(raw, () => 0.99);
  expect(first.content.questions.map((question) => question.sourceIndex)).not.toEqual(
    second.content.questions.map((question) => question.sourceIndex),
  );
  for (const question of first.content.questions) {
    expect(question.targetMidi).toBe(raw.content.questions[question.sourceIndex!].targetMidi);
  }
  const wrongIndices = new Set([1, 5]);
  const focused = first.content.questions.filter((question) => wrongIndices.has(question.sourceIndex!));
  expect(focused.map((question) => question.sourceIndex).sort()).toEqual([1, 5]);
  expect(focused.map((question) => question.targetMidi).sort()).toEqual(
    [raw.content.questions[1].targetMidi, raw.content.questions[5].targetMidi].sort(),
  );
});
it('keeps multi-note singing and progressive interval question order intact', () => {
  for (const id of ['professional_sightsing_3', 'interval_basic_l1']) {
    const raw = snapshot.tables.lessons.find((lesson) => lesson.id === id) as unknown as LessonContent;
    expect(adaptLesson(raw, () => 0).content.questions.map((question) => question.sourceIndex)).toEqual(
      raw.content.questions.map((_, index) => index),
    );
  }
});
