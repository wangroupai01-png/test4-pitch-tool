import { describe, expect, it } from 'vitest';
import { getNoteComparisonTip } from './feedbackData';

describe('note comparison direction', () => {
  it('describes the correct note as lower when the selected note was too high', () => {
    expect(getNoteComparisonTip(50, 48)).toContain('低一个全音');
    expect(getNoteComparisonTip(61, 60)).toContain('低半音');
    expect(getNoteComparisonTip(64, 60)).toContain('低 4 个半音');
  });
  it('describes the correct note as higher when the selected note was too low', () => {
    expect(getNoteComparisonTip(48, 50)).toContain('高一个全音');
    expect(getNoteComparisonTip(60, 61)).toContain('高半音');
    expect(getNoteComparisonTip(60, 64)).toContain('高 4 个半音');
  });
  it('keeps octave and large-distance directions consistent', () => {
    expect(getNoteComparisonTip(48, 60)).toContain('八度低了');
    expect(getNoteComparisonTip(60, 48)).toContain('八度高了');
    expect(getNoteComparisonTip(48, 55)).toContain('更高');
    expect(getNoteComparisonTip(55, 48)).toContain('更低');
  });
});
