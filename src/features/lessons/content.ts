import type { TheoryContent } from '../../components/game/TheorySection';
import { getMidiNoteName, NOTE_NAMES } from '../../utils/musicTheory';

export interface LessonQuestion {
  type: string;
  targetMidi?: number;
  options?: number[] | string[] | string[][];
  duration?: number;
  baseMidi?: number;
  intervalSemitones?: number;
  interval?: number | string;
  intervalName?: string;
  answer?: string;
  rootMidi?: number;
  chordType?: string;
  notes?: number[];
  startMidi?: number;
  tolerance?: number;
  description?: string;
  noteName?: string;
}

export interface LessonContent {
  id: string;
  skill_id: string;
  name: string;
  description: string;
  lesson_type: string;
  lesson_order: number;
  xp_reward: number;
  content: {
    type: string;
    questions: LessonQuestion[];
    passThreshold: number;
    timeLimit?: number;
    tolerance?: number;
    theory?: TheoryContent;
  };
}

export interface LessonChoice {
  value: string;
  label: string;
}
export interface AdaptedQuestion extends LessonQuestion {
  sourceIndex?: number;
  correctValue: string;
  choices: LessonChoice[];
  singingTargets: number[];
}
export interface AdaptedLesson extends Omit<LessonContent, 'content'> {
  content: Omit<LessonContent['content'], 'questions'> & { questions: AdaptedQuestion[] };
}

export const CHORD_NAMES: Record<string, string> = {
  major: '大三和弦',
  minor: '小三和弦',
  dim: '减三和弦',
  aug: '增三和弦',
  maj7: '大七和弦',
  min7: '小七和弦',
  dom7: '属七和弦',
  dim7: '减七和弦',
  m7b5: '半减七和弦',
};
export const CHORD_INTERVALS: Record<string, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
};
const midiIsValid = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 127;

export const shuffleChoices = <T>(items: readonly T[], random: () => number = Math.random): T[] => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.min(index, Math.max(0, Math.floor(random() * (index + 1))));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
};

export const adaptQuestion = (
  question: LessonQuestion,
  singing: boolean,
  random: () => number = Math.random,
): AdaptedQuestion => {
  const result: AdaptedQuestion = { ...question, correctValue: '', choices: [], singingTargets: [] };
  if (singing) {
    const targets = question.type === 'sing_sequence' ? question.notes : [question.targetMidi];
    if (!targets?.length || !targets.every(midiIsValid)) throw new Error('视唱题缺少有效目标音');
    result.singingTargets = targets as number[];
    return result;
  }
  if (question.type === 'identify') {
    if (!midiIsValid(question.targetMidi)) throw new Error('单音题目标音无效');
    const options = (question.options || []).filter(midiIsValid);
    // Historical content has a target missing from its choices. Keep its existing
    // target and distractors, and expose that target as a selectable answer.
    if (!options.includes(question.targetMidi)) options.push(question.targetMidi);
    result.correctValue = String(question.targetMidi);
    result.choices = [...new Set(options)].map((midi) => ({
      value: String(midi),
      label: getMidiNoteName(midi),
    }));
  } else if (question.type === 'melody') {
    const sequences = (question.options || []).filter(
      (option): option is string[] =>
        Array.isArray(option) && option.every((note) => typeof note === 'string'),
    );
    const expected = question.notes?.map((midi) => NOTE_NAMES[((midi % 12) + 12) % 12]).join('-');
    const matching = sequences.find((option) => option.join('-') === expected);
    // Preserve the answer in the historical content contract before shuffling.
    result.correctValue = question.answer || matching?.join('-') || sequences[0]?.join('-') || '';
    result.choices = shuffleChoices(
      sequences.map((option) => ({ value: option.join('-'), label: option.join(' → ') })),
      random,
    );
  } else if (['interval', 'interval_identify', 'chord', 'chord_identify'].includes(question.type)) {
    result.correctValue =
      question.type === 'interval_identify'
        ? question.intervalName || ''
        : question.answer || (question.chordType ? CHORD_NAMES[question.chordType] : '') || '';
    result.choices = (question.options || [])
      .filter((option): option is string => typeof option === 'string')
      .map((option) => ({ value: option, label: option }));
  } else {
    throw new Error('暂不支持这类课程题目');
  }
  if (!result.correctValue || !result.choices.some((option) => option.value === result.correctValue))
    throw new Error('题目没有可选的正确答案');
  if (question.type !== 'melody') result.choices = shuffleChoices(result.choices, random);
  return result;
};

export const adaptLesson = (lesson: LessonContent, random: () => number = Math.random): AdaptedLesson => {
  if (!lesson?.id || !Array.isArray(lesson.content?.questions) || !lesson.content.questions.length)
    throw new Error('课程暂无可练习题目');
  // Stable source indices identify the original enriched question even when its
  // display position changes. Singing sequences and progressive interval/chord
  // questions keep their instructional order.
  const questions = lesson.content.questions.map((question, sourceIndex) => ({
    ...adaptQuestion(
      { ...question, tolerance: question.tolerance ?? lesson.content.tolerance ?? 50 },
      lesson.lesson_type === 'sing',
      random,
    ),
    sourceIndex,
  }));
  const independentNotes =
    lesson.lesson_type === 'quiz' && questions.every((question) => question.type === 'identify');
  return {
    ...lesson,
    content: {
      ...lesson.content,
      passThreshold: Number.isFinite(lesson.content.passThreshold)
        ? Math.min(1, Math.max(0, lesson.content.passThreshold))
        : 0.7,
      questions: independentNotes ? shuffleChoices(questions, random) : questions,
    },
  };
};

export const scoreSingingSamples = (
  samples: readonly (number | null)[],
  target: number,
  tolerance = 50,
): number => {
  if (!samples.length) return 0;
  const allowed = Math.max(1, tolerance);
  return (
    samples.filter((value) => value !== null && Math.abs((value - target) * 100) <= allowed).length /
    samples.length
  );
};

export interface SingingDiagnostic {
  target: number;
  hitRate: number;
  voicedRate: number;
  medianCents: number | null;
  passed: boolean;
  status: 'matched' | 'silence' | 'high' | 'low' | 'unstable';
}

export const diagnoseSingingSamples = (
  samples: readonly (number | null)[],
  target: number,
  tolerance: number,
): SingingDiagnostic => {
  const voiced = samples.filter((value): value is number => value !== null && Number.isFinite(value));
  const deviations = voiced.map((value) => (value - target) * 100).sort((a, b) => a - b);
  const medianCents = deviations.length ? Math.round(deviations[Math.floor(deviations.length / 2)]) : null;
  const hitRate = scoreSingingSamples(samples, target, tolerance);
  const voicedRate = samples.length ? voiced.length / samples.length : 0;
  const passed = hitRate >= 0.6;
  const status = passed
    ? 'matched'
    : voicedRate < 0.3
      ? 'silence'
      : (medianCents ?? 0) > tolerance
        ? 'high'
        : (medianCents ?? 0) < -tolerance
          ? 'low'
          : 'unstable';
  return { target, hitRate, voicedRate, medianCents, passed, status };
};

const INTERVAL_STEPS: Record<string, number> = {
  同度: 0,
  纯一度: 0,
  减二度: 0,
  小二度: 1,
  大二度: 2,
  减三度: 2,
  增二度: 3,
  小三度: 3,
  大三度: 4,
  纯四度: 5,
  增四度: 6,
  减五度: 6,
  三全音: 6,
  纯五度: 7,
  增五度: 8,
  小六度: 8,
  大六度: 9,
  增六度: 10,
  小七度: 10,
  大七度: 11,
  增七度: 12,
  纯八度: 12,
  小九度: 13,
  大九度: 14,
  小十度: 15,
  大十度: 16,
  纯十一度: 17,
  增十一度: 18,
  纯十二度: 19,
  小十三度: 20,
  大十三度: 21,
};
const pitchClass: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Audio steps only use the existing question or its existing choices.
export const questionAudioSteps = (question: AdaptedQuestion, choice?: string): number[][] => {
  const value = choice ?? question.correctValue;
  if (question.type === 'identify') return [[Number(value)]];
  if (question.type.includes('interval')) {
    const base = question.baseMidi ?? question.rootMidi ?? 60;
    const interval =
      choice === undefined || value === question.correctValue
        ? (question.intervalSemitones ?? (typeof question.interval === 'number' ? question.interval : 0))
        : INTERVAL_STEPS[value];
    return interval === undefined ? [] : [[base], [base + interval]];
  }
  if (question.type.includes('chord')) {
    let root = question.rootMidi ?? 60;
    let kind = question.chordType || 'major';
    if (choice !== undefined && value !== question.correctValue) {
      const named = Object.entries(CHORD_NAMES).find(([, name]) => name === value);
      if (named) kind = named[0];
      else {
        const match = /^([A-G])([#b]?)(大三|小三)$/.exec(value);
        if (!match) return [];
        root =
          Math.floor(root / 12) * 12 +
          pitchClass[match[1]] +
          (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0);
        kind = match[3] === '大三' ? 'major' : 'minor';
      }
    }
    return [(CHORD_INTERVALS[kind] || []).map((interval) => root + interval)];
  }
  if (question.type === 'melody') {
    if (choice === undefined || value === question.correctValue)
      return (question.notes || []).map((note) => [note]);
    return value.split('-').map((name) => {
      const match = /^([A-G])([#b]?)(\d)?$/.exec(name);
      if (!match) return [];
      const octave = match[3] ? Number(match[3]) : 4;
      return [(octave + 1) * 12 + pitchClass[match[1]] + (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0)];
    });
  }
  return [];
};
