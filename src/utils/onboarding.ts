const recommendations = [
  { level: '完全新手', skill: 'single_note_1', name: '单音识别 I', message: '从中央 C 开始，认识常用音符。' },
  { level: '初级', skill: 'single_note_1', name: '单音识别 I', message: '试着分辨相邻的音。' },
  { level: '入门', skill: 'single_note_1', name: '单音识别 I', message: '先把常用音符练熟，再拓展音域。' },
  {
    level: '中级',
    skill: 'interval_basic',
    name: '音程基础',
    message: '你已经能听出一些高低变化。接下来，学会判断两个音的距离。',
  },
  {
    level: '进阶',
    skill: 'speed_identify',
    name: '快速识音',
    message: '你已经听出了大部分差别。试着在短时间内稳定地辨认单音。',
  },
  {
    level: '高级',
    skill: 'complex_intervals',
    name: '复杂音程',
    message: '刚才你分清了相近的音程。接下来试试增减音程。',
  },
] as const;

export const recommendation = (score: number) => recommendations[score] ?? recommendations[0];

export function onboardingFields(score: number, dailyGoal: number) {
  const points = Number.isInteger(score) && score >= 0 && score <= 5 ? score : 0;
  return {
    onboarding_step: 4,
    ability_test_score: points,
    ability_level: points <= 2 ? 'beginner' : points <= 4 ? 'intermediate' : 'advanced',
    daily_goal_minutes: [5, 10, 15].includes(dailyGoal) ? dailyGoal : 10,
    recommended_skill: recommendation(points).skill,
  };
}

export function guestOnboardingFields(storage: Pick<Storage, 'getItem'>) {
  const raw = storage.getItem('onboarding_data');
  if (raw) {
    try {
      const data = JSON.parse(raw);
      if (Number.isInteger(data?.score)) return onboardingFields(data.score, data.dailyGoal);
    } catch {
      /* Old clients stored the score separately. */
    }
  }
  const score = storage.getItem('onboarding_ability_score');
  if (score !== null) return onboardingFields(Number(score), 10);
  try {
    const prefs = JSON.parse(storage.getItem('onboarding_data') || '{}');
    if ([5, 10, 15].includes(prefs.dailyGoal))
      return { onboarding_step: 0, daily_goal_minutes: prefs.dailyGoal };
  } catch {
    /* No validated goal. */
  }
  return { onboarding_step: 0 };
}
