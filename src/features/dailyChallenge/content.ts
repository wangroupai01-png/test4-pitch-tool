export interface DailyQuestion {
  kind: 'note' | 'interval' | 'sing';
  targetMidi: number;
  options: number[];
  baseMidi?: number;
}

export const INTERVAL_LABELS: Record<number, string> = { 3: '小三度', 4: '大三度', 5: '纯四度', 7: '纯五度', 12: '纯八度' };
const BASIC_NOTES = [60, 62, 64, 65, 67, 69, 71, 72];
const EXTENDED_NOTES = [48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81];
const INTERVALS = [3, 4, 5, 7, 12];
const choose = <T,>(items: T[], random: () => number) => items[Math.min(items.length - 1, Math.floor(random() * items.length))];
const shuffle = <T,>(items: T[], random: () => number): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

export const dailyChallengeType = (day: number): string => ['random', 'quiz', 'sing', 'interval', 'mixed', 'speed', 'hard'][day];

// Each question is an isolated note or basic interval drill.
export const generateDailyQuestions = (day: number, random: () => number = Math.random): DailyQuestion[] => {
  const count = day === 2 ? 5 : day === 5 ? 8 : day === 6 ? 15 : 10;
  return Array.from({ length: count }, (_, index) => {
    const kind: DailyQuestion['kind'] = day === 2 ? 'sing' : day === 3 ? 'interval'
      : day === 4 ? (index % 2 ? 'sing' : 'note')
      : day === 0 ? choose<DailyQuestion['kind']>(['note', 'interval', 'sing'], random) : 'note';
    const pool = kind === 'interval' ? INTERVALS : day === 6 ? EXTENDED_NOTES : BASIC_NOTES;
    const targetMidi = choose(pool, random);
    return { kind, targetMidi, options: kind === 'sing' ? [] : shuffle([targetMidi, ...shuffle(pool.filter(value => value !== targetMidi), random).slice(0, 3)], random),
      ...(kind === 'interval' ? { baseMidi: 60 } : {}) };
  });
};
