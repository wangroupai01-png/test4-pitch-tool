import { describe, expect, it } from 'vitest';
import { dailyChallengeType, generateDailyQuestions } from './content';

describe('daily challenge weekly rotation', () => {
  it('uses five separate singing exercises on Tuesday and ten intervals on Wednesday', () => {
    expect(generateDailyQuestions(2)).toHaveLength(5);
    expect(generateDailyQuestions(2).every(question => question.kind === 'sing')).toBe(true);
    expect(generateDailyQuestions(3)).toHaveLength(10);
    expect(generateDailyQuestions(3).every(question => question.kind === 'interval' && question.baseMidi === 60 && question.options.includes(question.targetMidi))).toBe(true);
  });
  it('alternates five listening and five singing questions on Thursday', () => {
    const questions = generateDailyQuestions(4);
    expect(questions.filter(question => question.kind === 'note')).toHaveLength(5);
    expect(questions.filter(question => question.kind === 'sing')).toHaveLength(5);
  });
  it('randomizes Sunday exercise types without changing the weekday contracts', () => {
    for (const [random, expected] of [[0, 'note'], [0.4, 'interval'], [0.9, 'sing']] as const) {
      expect(generateDailyQuestions(0, () => random).every(question => question.kind === expected)).toBe(true);
    }
    expect(generateDailyQuestions(5)).toHaveLength(8);
    expect(generateDailyQuestions(6)).toHaveLength(15);
    expect([0,1,2,3,4,5,6].map(dailyChallengeType)).toEqual(['random','quiz','sing','interval','mixed','speed','hard']);
  });
});
