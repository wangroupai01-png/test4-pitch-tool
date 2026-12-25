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
    theory?: TheoryContent;
  };
}

export interface LessonChoice {
  value: string;
  label: string;
}
export interface AdaptedQuestion extends LessonQuestion {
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
  return result;
};

export const adaptLesson = (lesson: LessonContent, random: () => number = Math.random): AdaptedLesson => {
  if (!lesson?.id || !Array.isArray(lesson.content?.questions) || !lesson.content.questions.length)
    throw new Error('课程暂无可练习题目');
  return {
    ...lesson,
    content: {
      ...lesson.content,
      passThreshold: Number.isFinite(lesson.content.passThreshold)
        ? Math.min(1, Math.max(0, lesson.content.passThreshold))
        : 0.7,
      questions: lesson.content.questions.map((question) =>
        adaptQuestion(question, lesson.lesson_type === 'sing', random),
      ),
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
