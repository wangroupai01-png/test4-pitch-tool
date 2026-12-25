import type { LessonContent, LessonQuestion } from './content';
import type { TheoryContent, AudioExample, GuidedPractice } from '../../components/game/TheorySection';

const CHORD_NAMES: Record<string, string> = {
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
const INTERVAL_NAMES: Record<number, string> = {
  0: '纯一度',
  1: '小二度',
  2: '大二度',
  3: '小三度',
  4: '大三度',
  5: '纯四度',
  6: '三全音',
  7: '纯五度',
  8: '小六度',
  9: '大六度',
  10: '小七度',
  11: '大七度',
  12: '纯八度',
  13: '小九度',
  14: '大九度',
  15: '小十度',
  16: '大十度',
};
const INTERVAL_SEMITONES: Record<string, number> = {
  纯一度: 0,
  小二度: 1,
  大二度: 2,
  增二度: 3,
  减三度: 2,
  小三度: 3,
  大三度: 4,
  纯四度: 5,
  增四度: 6,
  三全音: 6,
  减五度: 6,
  纯五度: 7,
  增五度: 8,
  小六度: 8,
  大六度: 9,
  小七度: 10,
  大七度: 11,
  纯八度: 12,
  小九度: 13,
  大九度: 14,
  小十度: 15,
  大十度: 16,
};
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const noteName = (midi: number) => `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
const singleAnswerCourses: Record<string, { primary: string; contrast: string; explanation: string }> = {
  chord_l1: {
    primary: 'major',
    contrast: 'minor',
    explanation:
      '大三和弦的三个音距根音为 0、4、7 个半音，小三和弦为 0、3、7。中间的音降低一个半音，音色就变了。根音高低不决定大小。',
  },
  chord_l2: {
    primary: 'minor',
    contrast: 'major',
    explanation:
      '小三和弦由根音、小三度、纯五度组成。把中间的音升高一个半音就得到大三和弦。先听同根音对比，再把判断移到不同根音。',
  },
  seventh_chords_1: {
    primary: 'maj7',
    contrast: 'major',
    explanation:
      '大七和弦在大三和弦上增加一个距根音 11 个半音的大七度。先辨认三和弦的轮廓，再听新增的第四个音。它与根音上方的八度只差一个半音。',
  },
  seventh_chords_2: {
    primary: 'min7',
    contrast: 'minor',
    explanation:
      '小七和弦在小三和弦上增加距根音 10 个半音的小七度。不要只凭“柔和”判断，比较同根音的三个音与四个音，找出新增的上方声音。',
  },
  seventh_chords_3: {
    primary: 'dom7',
    contrast: 'maj7',
    explanation:
      '属七和弦和大七和弦都有大三和弦作底。区别在最上方的音：属七为小七度（10 个半音），大七为大七度（11 个半音）。保持根音相同，留意最高音降低一个半音的变化。',
  },
};

const combineExamples = (existing: AudioExample[] = [], added: AudioExample[] = []) =>
  [...existing, ...added].filter(
    (example, index, all) =>
      all.findIndex(
        (value) =>
          value.midi === example.midi &&
          value.secondMidi === example.secondMidi &&
          value.chordType === example.chordType,
      ) === index,
  );

const practice = (
  label: string,
  example: AudioExample,
  choices: string[],
  answer: string,
  explanation: string,
): GuidedPractice => ({ prompt: label, example, choices, answer, explanation });

const makeTheory = (lesson: LessonContent): TheoryContent => {
  const questions = lesson.content.questions;
  const first = questions[0] || { type: 'identify', targetMidi: 60 };
  const isChord = questions.some((q) => q.type.startsWith('chord'));
  const isInterval = questions.some((q) => q.type.startsWith('interval'));
  const isSinging = lesson.lesson_type === 'sing';
  const examples: AudioExample[] = [];
  let content = '';
  let keyPoints: string[] = [];
  if (isChord) {
    const types = [...new Set(questions.map((q) => q.chordType).filter((type): type is string => !!type))];
    const root = first.rootMidi ?? 60;
    content = `## 这节课听什么\n${lesson.description || lesson.name}。先听几个音同时响起的整体，再分辨它们与最低的根音是什么关系。\n## 一个可靠的听法\n先用同一根音比较两种和弦，留意中间音或最高音的变化。换了根音，和弦整体会变高或变低，但内部音程关系不变。`;
    if (lesson.id === 'chord_l4')
      content +=
        '\n## 根音与和弦性质\n这一课的选项同时包含音名与“大三”。先找最低的根音，再判断内部关系。C大三和弦和D大三和弦根音不同，但都是大三和弦。';
    if (lesson.id === 'seventh_chords_4')
      content +=
        '\n## 减七与半减七\n减七和弦由连续的小三度堆叠，距根音为0、3、6、9个半音。半减七为0、3、6、10。只差最高音一个半音，听同根音对比。';
    keyPoints = [
      '先比较同根音，再换根音验证。',
      '“明亮”或“紧张”可帮助记忆，判断仍以音程结构为准。',
      '测验前可反复听示范。测验中不提示正确答案。',
    ];
    types
      .slice(0, 3)
      .forEach((type) =>
        examples.push({ label: `${CHORD_NAMES[type] || type}示范`, midi: root, chordType: type }),
      );
  } else if (isInterval) {
    const intervals = [
      ...new Set(questions.map((q) => Number(q.intervalSemitones ?? q.interval)).filter(Number.isFinite)),
    ];
    const names = intervals.map((value) => `${INTERVAL_NAMES[value] || `${value}个半音`}（${value}个半音）`);
    const base = first.baseMidi ?? first.rootMidi ?? 60;
    content = `## 先听两个音的距离\n${lesson.name}关注${names.slice(0, 4).join('、')}。音程描述两个音相隔多远，不是第二个音单独叫什么。\n## 怎么比较\n把第一个音当参照，听第二个音向上跨了多少。先比较同一起点的示范，再用不同起点练习，避免只记住某一个音高。`;
    if (lesson.id === 'interval_adv_l1')
      content +=
        '\n## 小六度与大六度\n小六度是8个半音，大六度是9个半音。两者都比纯五度更宽。固定起点，听第二个音提高一个半音的变化。';
    else if (lesson.id === 'interval_adv_l2')
      content +=
        '\n## 小七度与大七度\n小七度是10个半音，大七度是11个半音。先听八度作参照：大七度比八度少1个半音，小七度少2个半音。';
    else if (lesson.id === 'interval_adv_l3')
      content +=
        '\n## 三全音放在四度、五度之间比较\n纯四度是5个半音，三全音是6个半音，纯五度是7个半音。用同一起点依次比较，不必依赖某首歌的开头。';
    else if (lesson.skill_id === 'complex_intervals')
      content +=
        '\n## 听觉与命名\n复合音程超过八度，可以先减去12个半音辨认基本距离。同样的半音数可能有不同的记谱名称，单凭声音无法区分等音名称。请结合题目提供的信息。';
    else
      content +=
        '\n## 混合辨别\n如果两个选项接近，就以更熟悉的音程作参照，反复比较距离。没有把握时先重听，不急着给声音贴标签。';
    keyPoints = [
      '先记住起点，再听终点。',
      '换了起点，半音距离相同仍是同一种基本音程。',
      '新音程先做对比，综合测验再独立判断。',
    ];
    intervals
      .slice(0, 3)
      .forEach((value) =>
        examples.push({
          label: INTERVAL_NAMES[value] || `${value}个半音`,
          midi: base,
          secondMidi: base + value,
        }),
      );
  } else if (isSinging) {
    const target = first.targetMidi ?? first.notes?.[0] ?? 60;
    const duration = first.duration ?? 2000;
    content = `## 先听，再轻轻跟唱\n${lesson.name}先从${noteName(target)}这样的单音开始。听清目标音，等示范结束后，用舒服的“呜”或“啊”跟唱，不要为了追到音高而用力挤嗓子。\n## 怎样看反馈\n音高线在目标上方时轻轻降低，下方时轻轻提高。先找到大致位置，再保持稳定。静音和唱偏的时间也会计入评分。不要只在一瞬间碰到目标音。`;
    if (lesson.name.includes('音域') || lesson.name.includes('扩展'))
      content +=
        '\n## 保持舒适\n这一课会改变目标音高。感到紧绷就暂停或停止，不需要为了完成题目勉强唱到不舒服的音。';
    else if (lesson.name.includes('稳定') || duration >= 3000)
      content += `\n## 稳住长音\n保持气流平稳，目标持续时间约${Math.round(duration / 1000)}秒。先以小音量找到音，再尽量减少上下晃动。`;
    else if (lesson.name.includes('精准') || lesson.name.includes('大师') || lesson.name.includes('变化'))
      content +=
        '\n## 从大致唱准到细调\n先让声音接近目标，再做细小调整。升降号表示相邻半音，不需要突然加大音量。';
    keyPoints = [
      '允许麦克风后，等倒计时结束再唱。',
      '先练单音，遇到题库中的多个目标时逐个保持。',
      '权限失败不计分，可以检查设置后重试。',
    ];
    examples.push({ label: `先听目标音 ${noteName(target)}`, midi: target });
  } else if (questions.some((q) => q.type === 'melody')) {
    content = `## 听清已有题目中的方向\n${lesson.name}要把题库中的短句与选项匹配。先听音往上、往下还是停在原处，再比较相邻音是靠近还是跳开。\n## 分段记忆\n先记住开头和结尾，再重听中间的变化。可以多次重放同一道题，不必在第一次播放时记住所有音。`;
    keyPoints = [
      '先听整体方向，再看选项。',
      '音名中的数字表示八度位置，比较时别漏掉。',
      '先选最有把握的片段，再核对整句。',
    ];
  } else {
    const targets = [
      ...new Set(
        questions.map((q) => q.targetMidi).filter((value): value is number => typeof value === 'number'),
      ),
    ];
    const names = targets.slice(0, 6).map(noteName);
    content = `## 这一课的参照音\n${lesson.name}会用到${names.join('、')}。先听一个熟悉的参照，再比较其他音比它高还是低。音名后的数字表示八度，例如C3比C4低一个八度，C5比C4高一个八度。\n## 建立听音顺序\n先不看选项听一次，在心里留下大致音高，再看候选音名。不确定时重听，或回到示范比较。`;
    if (lesson.skill_id === 'speed_identify')
      content +=
        '\n## 速度建立在准确上\n计时前先熟悉选项，优先听清与参照音的距离。出现连续错误时放慢判断，下次再逐步提速。';
    keyPoints = ['先选一个参照音。', '区分音名与八度位置。', '测验把不同目标混合出现，不按固定按钮作答。'];
    targets.slice(0, 3).forEach((midi) => examples.push({ label: `${noteName(midi)}示范`, midi }));
  }
  return {
    title: lesson.name.includes('测验') ? '测验前，把听音方法整理好' : `听懂${lesson.name}的关键`,
    content,
    keyPoints,
    audioExamples: examples,
    estimatedTime: 75,
  };
};

export const enrichLesson = (lesson: LessonContent): LessonContent => {
  if (!lesson?.content || !Array.isArray(lesson.content.questions)) return lesson;
  const existing = lesson.content.theory;
  const generated = makeTheory(lesson);
  const baseTheory = existing
    ? {
        ...generated,
        ...existing,
        keyPoints: existing.keyPoints?.length ? existing.keyPoints : generated.keyPoints,
        audioExamples: existing.audioExamples?.length ? existing.audioExamples : generated.audioExamples,
      }
    : generated;
  let questions: LessonQuestion[] = lesson.content.questions.map<LessonQuestion>((question) => ({
    ...question,
    options: question.options?.map((option) =>
      Array.isArray(option) ? [...option] : option,
    ) as LessonQuestion['options'],
    notes: question.notes ? [...question.notes] : undefined,
  }));
  questions = questions.map((question) => {
    if (!question.type.startsWith('interval') || !Array.isArray(question.options)) return question;
    const correct = question.intervalName || question.answer;
    const semitones = Number(question.intervalSemitones ?? question.interval);
    return {
      ...question,
      options: question.options.filter(
        (option) =>
          typeof option === 'string' && (option === correct || INTERVAL_SEMITONES[option] !== semitones),
      ) as string[],
    };
  });
  let theory: TheoryContent = { ...baseTheory };
  if (lesson.id === 'single_note_1_l1') {
    const guidedPractice = [
      practice(
        '先辨认参照音：这个音叫什么？',
        { label: '听参照音', midi: 60 },
        ['C4', 'D4'],
        'C4',
        '这是中央C。再听一遍，把它留作接下来的参照。',
      ),
      practice(
        '再比较另一个音：它比中央C高，叫什么？',
        { label: '听对比音', midi: 62 },
        ['C4', 'D4'],
        'D4',
        'D4比C4高两个半音。先比较高低，再记住它们的音名。',
      ),
    ];
    theory = {
      ...theory,
      title: '听清 C 和 D 的区别',
      compact: true,
      content: '先找到两根黑键，左边紧挨着的白键是C。听C4作参照，再听右边稍高一点的D4。',
      details:
        '这节课先用C4和D4建立参照。找到位置后，可以先不看图，闭上眼听一遍，再比较哪个更高。测验会混合出现这两个音，选项位置也会变化。',
      keyPoints: ['两根黑键左边的白键是C。', 'D在C右边，声音稍高。', '先做示范练习，再独立判断。'],
      guidedPractice,
      audioExamples: [
        { label: 'C4 · 参照音', midi: 60 },
        { label: 'D4 · 高一点', midi: 62 },
      ],
      estimatedTime: 90,
    };
    if (!questions.some((question) => question.targetMidi === 62))
      questions = questions.flatMap<LessonQuestion>((question) => [
        { ...question, options: [60, 62] },
        { type: 'identify', targetMidi: 62, options: [60, 62] },
      ]);
  }
  const comparison = singleAnswerCourses[lesson.id];
  if (comparison) {
    const primary = CHORD_NAMES[comparison.primary],
      contrast = CHORD_NAMES[comparison.contrast];
    const root = questions[0]?.rootMidi ?? 60;
    const guidedPractice = [
      practice(
        '先听本课的目标和弦',
        { label: primary, midi: root, chordType: comparison.primary },
        [primary, contrast],
        primary,
        comparison.explanation,
      ),
      practice(
        '对比后，再判断这一次的和弦',
        { label: contrast, midi: root, chordType: comparison.contrast },
        [primary, contrast],
        contrast,
        comparison.explanation,
      ),
    ];
    theory = {
      ...theory,
      content: `${baseTheory.content}\n\n## 用对比找到变化\n${comparison.explanation}\n\n## 接下来怎么练\n先做两道有反馈的示范练习，再进入独立测验。两种和弦数量相同，换根音也要独立判断。`,
      guidedPractice,
      audioExamples: combineExamples(baseTheory.audioExamples, [
        { label: `${primary} · 同根音`, midi: root, chordType: comparison.primary },
        { label: `${contrast} · 同根音`, midi: root, chordType: comparison.contrast },
      ]),
      estimatedTime: 105,
    };
    if (!questions.some((question) => question.chordType === comparison.contrast))
      questions = questions.flatMap<LessonQuestion>((question, index) => {
        const original = { ...question, options: [primary, contrast] };
        const other: LessonQuestion = {
          ...question,
          chordType: comparison.contrast,
          answer: contrast,
          options: [primary, contrast],
        };
        // The content of every 0-based question number stays stable across visits.
        return index % 2 ? [other, original] : [original, other];
      });
  }
  // Repeated enrichment preserves both the question order and the original theory text.
  if (existing?.guidedPractice?.length) theory = existing;
  return { ...lesson, content: { ...lesson.content, questions, theory } };
};
