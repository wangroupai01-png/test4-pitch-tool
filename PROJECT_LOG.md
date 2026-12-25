# 🎵 Melody Challenger 项目开发日志

## 项目概述
**项目名称**: Melody Challenger (音高大师 / PitchMaster)  
**域名**: www.melodychallenger.com  
**部署平台**: Vercel (自动部署)  
**仓库**: https://github.com/wangroupai01-png/test4-pitch-tool.git  

## 技术栈
- **框架**: React 19 + TypeScript
- **构建工具**: Vite
- **样式**: Tailwind CSS (Neo-Brutalism 风格)
- **动画**: Framer Motion
- **路由**: React Router DOM
- **音频**: Web Audio API + Salamander Grand Piano 采样
- **音高检测**: Pitchfinder (YIN 算法)
- **特效**: canvas-confetti
- **后端**: Supabase (认证 + 数据库)
- **状态管理**: Zustand (带持久化)

---

## 关键开发节点

### 2026-12-25 · v3.5.0 每日练耳与错音复练

- 学习中心提供试听键盘、五题起点测评、每日计划、按本机记录更新的错音本与周报。访客可续课。
- 课程使用公开快照并在后台更新。补齐 34 节课的讲解，6 节单一答案课程改为示范后混合辨认，独立测验先听再答。
- 限时训练等待声音启动，音色迟到时使用基础音。音准精修继承课程标准，视唱可逐音回看与复练。
- 练习场增加三键听辨和哼唱试音。30 天挑战支持手动备份进度，访客可进入每日挑战。
- 沿用原云端结算与认证，不需要数据库迁移。本机练习记录和挑战进度按访客或账号隔离。

### 2026-12-25 · v3.4.1 课程、练习与进度修复

- 前端兼容现有课程数据，补齐和弦、低音和多音视唱的判题逻辑，超时后可继续。保存成功后才展示已到账的课程和挑战奖励。
- 修正录音资源释放、哼唱保持时间、生命值和倒计时。30 天挑战支持复练、跨标签更新与异常记录恢复。
- 每日挑战按星期切换题型。好友 PK 支持续赛、保存重试和结果刷新。
- 统计使用实际学习记录，统一复习日期和成就计数。补齐找回密码、资料保存、目标同步、加载失败重试及导航名称。
- 更新依赖和回归测试。复用现有 Supabase 表和函数，无需数据库迁移。

### 2026-09-15: v3.4 30 天音感挑战

- 新增每天约 8 分钟的30天主训练线，将课程、练习、挑战、奖励和周报告串成闭环。
- 内容覆盖单音、音程、麦克风模唱、和弦与旋律，不再只是散落功能入口。
- 增加60%挑战门槛、自然日解锁和收藏奖励，形成次日回访理由。
- 第一版进度保存在本地浏览器，未实现跨设备同步。

### 2026-09-15: v3.3.1 小规模试用前收尾

- 新增 PWA 更新提示，避免已打开页面长期停留旧版本。
- 修复音高 RAF、录音 URL、课程与哼唱延迟任务的卸载清理。
- 高风险 Hook warning 清零，总 warning 从 21 降至 10。
- 增加公开课程配置快照、自动校验和恢复手册；用户数据不进入 Git。
- 已发送测试账号密码恢复邮件，需在邮箱内完成重置。
- 目标阶段切换为 5–10 人小规模试用，暂停继续增加功能。

### 2026-09-15: v3.2 稳定性重启

- 增加测试、CI、错误边界、路由懒加载和可回滚发布记录。
- 修复认证重复监听、游客数据同步时序、麦克风权限悬挂、迟到媒体流泄漏和游戏次数重复累计。
- 优化音高检测计算频率、首屏音频请求、PWA 写入策略和生产拆包。
- 后端不可用时保留游客听音与音准练习入口。
- 生产依赖漏洞归零；17 项测试、生产构建、GitHub Actions 和 Vercel Production deployment 通过。
- 当前环境无法连接 Supabase，登录、云端进度和好友 PK 留待具备后端网络条件时补充全链路验收。
- 后续确认 Supabase 项目是免费套餐闲置暂停；已从控制台恢复。Auth、技能、课程、登录会话、XP 和课程进度读取验证正常。

### 2026-02-04: Bug 修复 + 踩坑总结

#### 修复的 Bug

**1. 新手引导页面完成后反复循环**
- 用户完成 onboarding 后会被反复重定向回 onboarding 页面
- **原因**: `Onboarding.tsx` 只更新了 localStorage，没有调用 `setOnboardingCompleted()` 更新 Zustand 全局状态
- **修复**: 在 `handleComplete` 和 `handleSkip` 中调用 `setOnboardingCompleted()`

**2. 游客登录引导弹窗自动消失**
- 弹窗出现约1秒后自动消失
- **原因**: 
  - z-index 不够高（50），可能被其他元素遮挡
  - 结果页面按钮没有禁用，用户可能误触导致页面导航
- **修复**: 
  - z-index 从 50 提高到 100
  - 弹窗显示时禁用"下一关"、"返回目录"、"再练一次"按钮
  - 遮罩层添加 `onClick stopPropagation`

**3. GuestOnboardingCheck 状态管理错误**
- 使用 `useState` 存储重定向状态，一旦设为 true 就不会重置
- **修复**: 改用直接条件判断，同时检查全局状态和 localStorage

#### 踩坑记录

**1. 状态更新不完整 (重复犯错)**
- ❌ 问题：只更新 localStorage，不更新全局状态（类似之前"分数保存逻辑"问题）
- ✅ 教训：**任何需要持久化的状态，必须同时更新 localStorage 和 Zustand store**

**2. 组件重定向使用 useState (新问题)**
- ❌ 问题：用 `useState` + `useEffect` 控制 `<Navigate />`，状态不会自动重置
- ✅ 解决：直接在 render 中判断条件返回 `<Navigate />`，不要用中间状态

**3. 弹窗 z-index 太低 (新问题)**
- ❌ 问题：z-index: 50 可能被页面其他元素（如动画、浮动按钮）遮挡
- ✅ 解决：重要弹窗（登录、提示）使用 z-index: 100+

**4. 弹窗显示时未禁用背后交互 (新问题)**
- ❌ 问题：弹窗背后的按钮仍可点击，导致意外导航
- ✅ 解决：弹窗显示时，禁用背后所有交互元素

#### 对照历史踩坑

| 错误类型 | 之前案例 | 今天案例 |
|---------|---------|---------|
| 状态同步不完整 | 分数保存只更新数据库不更新 UI | onboarding 只更新 localStorage 不更新 store |
| 边界情况处理 | `.single()` 查询空记录报错 | `useState` 重定向状态不重置 |
| UI 层级问题 | - | 弹窗 z-index 太低 |

#### 经验总结

1. **双重状态同步**: localStorage ⟷ Zustand store 必须同步更新
2. **条件渲染优于状态驱动**: 对于导航/重定向，直接判断比 useState 更可靠
3. **弹窗设计原则**: 高 z-index + 禁用背后交互 + 明确关闭方式
4. **测试完整流程**: 不只测试正常路径，也要测试从头到尾的完整用户旅程

---

### 2026-02-04: 第二轮 Bug 修复

#### 修复的 Bug

**1. 设置界面保存按钮持续加载**
- **原因**: `supabase.from('profiles').upsert()` 缺少 `onConflict: 'id'` 参数
- **历史踩坑**: 项目日志明确记录过 "upsert 需要指定 onConflict"，但仍然犯错
- **修复**: 添加 `{ onConflict: 'id' }`

**2. 用户无法退出登录**
- **原因**: signOut 函数没有完善的错误处理，API 失败时状态未清除
- **修复**: 添加 try-catch，确保无论 API 是否成功都清除本地状态

**3. 游客注册后数据未同步**
- **原因**: `syncGuestDataToCloud` 只同步了 leaderboard，没有同步 XP
- **修复**: 扩展函数，同步游客完成的课程数转换为初始 XP

#### 踩坑记录

**1. upsert 缺少 onConflict (重复犯错！)**
- ❌ 这是第二次犯同样的错误
- ❌ 明明在日志中记录过，但新代码仍然遗漏
- ✅ 教训：**每次写 upsert 时，必须检查是否有 onConflict**

**2. 异步函数错误处理不完整**
- ❌ signOut 中 API 调用失败时，后续状态清除不执行
- ✅ 教训：**异步函数必须用 try-catch 包裹，确保后续逻辑执行**

**3. 功能实现不完整**
- ❌ syncGuestDataToCloud 只实现了部分同步逻辑
- ✅ 教训：**同步功能需要列清单：哪些数据需要同步？检查是否都覆盖了**

#### 错误模式分析

| 错误 | 首次出现 | 今日重犯 | 根因 |
|-----|---------|---------|------|
| upsert 缺 onConflict | 2026-01-23 | ✅ 重犯 | 复制代码时未检查 |
| 状态同步不完整 | 今天早些时候 | ✅ 同类 | 只考虑正常路径 |

**改进措施**:
1. 写 upsert 时强制检查 onConflict
2. 异步函数统一使用 try-catch
3. 同步功能写前先列数据清单

---

### 2026-02-03: 代码审查与构建测试

#### 工作内容
**1. 自动化测试尝试**
- 尝试使用 `test-melody-webapp` 技能进行端到端测试
- 验证构建通过 (`npm run build`)
- 验证开发服务器启动正常 (`npm run dev`)
- **受限**: 由于测试工具连接问题，未能完成完整的点击流测试

**2. 代码审查**
- **FriendPK.tsx**: 
  - 逻辑完整 (Loading -> Ready -> Playing -> Final)
  - 使用 `useAudioPlayer` 和 `playNote`，依赖正确
  - UI 风格统一 (Neo-Brutalism)
  - 发现 `as any` 使用，建议后续优化
- **friendService.ts**:
  - 完整的 CRUD 操作
  - 类型定义完善
  - 错误处理健壮

#### 下一步计划
- 解决自动化测试工具连接问题
- 完善 `FriendPK` 的音频上下文处理（确保 iOS 兼容性）
- 优化 TypeScript 类型，移除 `as any`

---

### 2026-01-28: 好友系统 + 专业篇课程

#### 新增功能

**1. 好友系统 v2.0**
- 搜索用户（按用户名）
- 发送/接受/拒绝好友请求
- 好友列表管理（显示XP和等级）
- 好友 PK 挑战功能（听音识别）
- PK 题目同步（双方做同样题目）
- 24小时挑战过期机制
- 胜负平局判定

**相关文件**:
- `src/pages/Friends.tsx` - 好友页面（重构）
- `src/pages/FriendPK.tsx` - PK对战页面（新增）
- `src/utils/friendService.ts` - 好友服务（新增）
- `src/lib/add-friends-system.sql` - 数据库架构（更新）

**2. 专业篇课程**
- **复杂音程**: 增减音程、复合音程（九度、十度等）
- **七和弦**: 大七、小七、属七、减七、半减七和弦识别
- **旋律听写**: 3-5音符短旋律听记
- **专业视唱**: 大跳音程、变化音、复杂旋律

**相关文件**:
- `src/lib/add-advanced-skills.sql` - 专业课程数据
- `src/pages/LessonPage.tsx` - 扩展支持新题型

#### 数据库更新
需要运行:
- `src/lib/add-friends-system.sql` - 好友系统表
- `src/lib/add-advanced-skills.sql` - 专业课程内容

---

### 2026-01-28: 练习模式增强 + 协作规范

#### 新增功能

**1. 自由哼唱 - 录音回放功能**
- 使用 MediaRecorder API 录制用户声音
- 录音列表，最多保留5条
- 支持播放、删除录音
- 显示录音时长

**相关文件**:
- `src/pages/FreeMode.tsx` - 录音状态和UI
- `src/hooks/usePitchDetector.ts` - 暴露 mediaStream

**2. 自由哼唱 - 目标音辅助线**
- 可选开启的目标音参考线
- 滑动条选择目标音 (C3-C6)
- 试听目标音功能
- 可视化器中显示绿色目标线

**相关文件**:
- `src/pages/FreeMode.tsx` - 目标音控制UI
- `src/components/game/PitchVisualizer.tsx` - 已支持 targetMidi

**3. 哼唱闯关 - 技能道具系统**
- 跳过道具: 跳过当前关卡，不加分
- 提示道具: 播放目标音3次
- 重置道具: 重置进度但不扣命
- 每局游戏3个道具，用完不补充

**相关文件**:
- `src/pages/SingMode.tsx` - 道具状态和使用逻辑

**4. 协作开发规范**
- `.cursor/rules/development-workflow.mdc` - AI协作开发规则
- `PROJECT_STATUS.md` - 一眼能看懂的项目管理文件

#### 协作开发流程
1. 开发前：阅读 PRD、PROJECT_LOG、VERSION_HISTORY
2. 开发中：遵循规范，记录日志
3. 开发后：本地测试 → 通知验收 → 验收通过 → 推送 GitHub
4. 版本管理：更新 VERSION_HISTORY.md，创建 Git 标签

---

### 2026-01-26: Phase 4 - 智能学习系统 (v2.2)

#### 新增功能

**1. 间隔重复复习系统**
- 基于 SM-2 算法的智能复习调度
- 根据用户表现自动计算下次复习时间
- 难度因子自适应调整 (1.3 - 2.5)

**相关文件**:
- `src/utils/spacedRepetition.ts` - SM-2 算法实现
- `src/utils/reviewService.ts` - 复习服务（数据库操作）
- `src/lib/add-review-system.sql` - 复习系统数据表

**2. 复习中心页面**
- 页面路由 `/review`
- 显示待复习课程列表（按优先级排序）
- 统计卡片：已过期、今日待复习、即将复习、已掌握
- 一键开始复习功能

**相关文件**:
- `src/pages/Review.tsx` - 复习中心页面

**3. 自动添加复习计划**
- 完成课程后自动创建/更新复习计划
- 根据得分计算质量评分 (0-5)
- 自动计算下次复习日期

**4. 薄弱点分析**
- 记录每道题的答题统计
- 分析正确率低于 70% 的薄弱点
- 在复习中心显示薄弱点列表

**5. 学习页面复习入口**
- 有待复习内容时显示醒目入口卡片
- 显示待复习数量

#### 数据库更新
需要运行以下 SQL 脚本：
- `src/lib/add-review-system.sql` - 复习系统表和薄弱点统计表

---

### 2026-01-25: Phase 2 - 激励系统 (v2.1)

#### 新增功能

**1. 成就系统扩展**
- 17种成就，按类型分组：学习成就、技能成就、打卡成就、等级成就、经验成就
- 成就解锁时显示全局弹窗 `AchievementToast`
- 成就页面 `/achievements`：展示所有成就和解锁进度
- 自动检测成就解锁条件

**相关文件**:
- `src/components/game/AchievementToast.tsx` - 成就弹窗
- `src/pages/Achievements.tsx` - 成就展示页
- `src/utils/achievementChecker.ts` - 成就检测逻辑
- `src/lib/add-achievements-data.sql` - 成就数据 SQL

**2. 连续打卡追踪**
- 完成课程时自动更新打卡记录
- 计算连续天数和最长连续天数
- 打卡记录存储在 `user_streaks` 表

**3. 每日挑战完整实现**
- 页面路由 `/daily-challenge`
- 每日生成随机题目（根据星期几变化难度）
- 完成后奖励 50 XP
- 分数保存在 `daily_challenge_scores` 表

**相关文件**:
- `src/pages/DailyChallenge.tsx` - 每日挑战页
- `src/lib/add-daily-challenge-table.sql` - 每日挑战数据表

**4. 升级动效**
- 升级时触发全屏动画 + 撒花特效
- 使用 `canvas-confetti` 实现

**相关文件**:
- `src/components/game/LevelUpToast.tsx` - 升级动画

**5. 音程课程支持**
- 课程页面支持音程类型题目
- 播放两个音符（基础音 + 音程音）
- 选项为音程名称（如"大二度"、"纯五度"）

**6. UI 优化**
- 技能详情页添加「更多课程敬请期待」卡片
- 修复已完成课程卡片透明度问题
- 增加底部导航栏与内容区间距

#### 数据库更新
需要运行以下 SQL 脚本：
- `src/lib/add-interval-lessons.sql` - 音程基础 5 节课程
- `src/lib/add-achievements-data.sql` - 成就数据
- `src/lib/add-daily-challenge-table.sql` - 每日挑战表

---

### 2026-01-23: Phase 1 - 学习系统重构 (v2.0 开发中)

#### 新增功能

**1. 底部 Tab 导航布局**
- 四个主 Tab：学习、练习、竞技、我的
- 入口 `/` 重定向到 `/learn`
- 原有页面（FreeMode、QuizMode、SingMode）保持全屏模式

**相关文件**:
- `src/components/layout/TabLayout.tsx`
- `src/App.tsx` (路由重构)

**2. 技能树系统**
- 按类别分组：基础篇、进阶篇、专业篇
- 技能进度显示、前置技能解锁逻辑
- 课程列表、星级评价

**相关文件**:
- `src/pages/Learn.tsx` - 学习中心
- `src/pages/SkillDetail.tsx` - 技能详情页
- `src/pages/LessonPage.tsx` - 课程学习页

**3. 课程学习流程**
- 播放目标音 → 选择答案 → 反馈 → 进入下一题
- 完成后显示得分和星级
- 自动解锁下一课程

**4. XP 经验值系统**
- 完成课程获得 XP
- 完成技能获得额外 XP
- 等级进度条显示在 Tab 导航上方
- 等级配置表 (1-50级)

**相关文件**:
- `src/components/game/XPBar.tsx`
- `src/lib/supabase-schema-v2.sql` (数据库扩展)

**5. 竞技场页面**
- 每日挑战入口 (按星期显示不同类型)
- 排行榜入口
- 联赛系统 / 好友PK (即将上线占位)

**相关文件**:
- `src/pages/Compete.tsx`

**6. 个人中心页面**
- 用户头像、等级、XP 显示
- 统计数据：连续打卡、完成技能、完成课程、解锁成就
- 退出登录

**相关文件**:
- `src/pages/Profile.tsx`

**7. 数据库扩展 Schema**
- `skills` - 技能定义
- `lessons` - 课程内容 (JSONB 存储题目配置)
- `user_skill_progress` - 用户技能进度
- `user_lesson_progress` - 用户课程进度
- `user_xp` - 用户经验值和等级
- `xp_logs` - XP 获取记录
- `level_config` - 等级配置
- `user_streaks` - 打卡记录
- `achievements` - 成就定义
- `user_achievements` - 用户成就

**相关文件**:
- `src/lib/supabase-schema-v2.sql`

#### 注意事项
- 需要在 Supabase 中运行 `supabase-schema-v2.sql` 才能使用新功能
- 此分支为开发分支 `dev-major-update`，尚未合并到 master

---

### 2026-01-23: 音高检测升级 + 分数保存修复 + 昵称编辑功能

#### 有效改动

**1. 音高检测算法升级 (YIN 算法)**
- 从简单自相关升级为 YIN 算法，精度更高
- FFT 缓冲区从 2048 增加到 4096
- 添加中值滤波器消除检测抖动
- 禁用浏览器自动音频处理 (echoCancellation, noiseSuppression, autoGainControl)

**相关文件**:
- `src/utils/pitchDetection.ts` - YIN 算法实现
- `src/hooks/usePitchDetector.ts` - 添加平滑处理

**2. 分数保存逻辑修复**
- 跳过 score=0 的保存，避免创建空记录
- 添加详细的控制台日志 `[QuizMode]` / `[SingMode]`
- 使用 `.select()` 确认更新操作成功
- 正确比较新分数和数据库最高分

**相关文件**:
- `src/pages/QuizMode.tsx`
- `src/pages/SingMode.tsx`

**3. 排行榜和用户成绩修复**
- 使用 `.maybeSingle()` 替代 `.single()` 避免 406 错误
- 添加 profiles 查询获取用户名
- 简化错误处理，避免查询卡住

**相关文件**:
- `src/components/game/Leaderboard.tsx`
- `src/components/auth/UserButton.tsx`

**4. 昵称编辑功能**
- 在设置页面添加昵称编辑功能
- 昵称保存到 Supabase profiles 表
- 排行榜显示用户昵称

**相关文件**:
- `src/components/auth/UserButton.tsx` - 添加设置模态框
- `src/store/useUserStore.ts` - 添加 updateProfile 函数

**5. Vercel SPA 路由修复**
- 添加 `vercel.json` 配置文件
- 所有路由重写到 `index.html`

**相关文件**:
- `vercel.json`

#### 踩坑记录 (行不通的方法)

**1. 排行榜使用 `.single()` 查询**
- ❌ 问题：当没有匹配记录时抛出 406 错误
- ✅ 解决：改用 `.maybeSingle()`，无记录时返回 null

**2. 分数保存使用 upsert 直接覆盖**
- ❌ 问题：upsert 会用新值覆盖，不会保留最高分
- ✅ 解决：先查询现有记录，比较后再更新

**3. 排行榜同时查询 leaderboard + profiles 表**
- ❌ 问题：profiles 查询可能卡住导致排行榜无法加载
- ✅ 解决：用 try-catch 包裹 profiles 查询，失败时显示默认用户名

**4. 音高检测简单自相关算法**
- ❌ 问题：容易受噪音干扰，检测不稳定
- ✅ 解决：改用 YIN 算法 + 中值滤波

**5. 浏览器音频自动处理**
- ❌ 问题：echoCancellation/noiseSuppression 会干扰音高检测
- ✅ 解决：在 getUserMedia 时显式禁用这些功能

---

### 2026-01-20: Supabase 集成 (用户系统 + 排行榜 + 分享)
**新增功能**:
- 游客模式：数据存储在本地 localStorage
- 邮箱登录/注册：使用 Supabase Auth
- 排行榜系统：展示全服玩家最高分
- 分享功能：Web Share API + 复制链接

**相关文件**:
- `src/lib/supabase.ts` - Supabase 客户端配置
- `src/lib/supabase-schema.sql` - 数据库表结构
- `src/store/useUserStore.ts` - 用户状态管理 (Zustand)
- `src/components/auth/AuthModal.tsx` - 登录/注册弹窗
- `src/components/auth/UserButton.tsx` - 用户按钮组件
- `src/components/ui/ShareButton.tsx` - 分享按钮
- `src/components/game/Leaderboard.tsx` - 排行榜组件

**Supabase 配置**:
- Project ID: `xuxfmetjjfeaexwllpyd`
- 数据库表: `profiles`, `leaderboard`
- RLS 策略已启用

---

### 2026-01-20: 移动端适配优化
**变更内容**:
- 所有页面响应式布局优化 (Home, FreeMode, QuizMode, SingMode)
- 钢琴键盘响应式尺寸 + 横向滚动支持
- 禁用页面缩放，添加 PWA meta 标签
- 添加 safe-area 适配刘海屏
- 隐藏滚动条工具类 `.hide-scrollbar`

**相关文件**:
- `src/pages/*.tsx` - 所有页面
- `src/components/game/PianoKeyboard.tsx`
- `src/index.css`
- `index.html`

---

### 2026-01-20: 钢琴音色优化
**问题**: 合成音色电子感太重  
**解决方案**: 改用 Salamander Grand Piano 采样 (CDN 加载)

**相关文件**:
- `src/hooks/useAudioPlayer.ts`

**技术细节**:
```typescript
// 采样 CDN 地址
const SAMPLE_BASE_URL = 'https://cdn.jsdelivr.net/gh/surikov/webaudio-tinysynth@gh-pages/sounds/salamander/';
// 预加载 C3-C6 范围的音符
// 加载失败时回退到 sine 波形
```

---

### 2026-01-20: 音高可视化器修复
**问题**: 
1. 可视化器下方出现黑色空白区域
2. 视图随用户音高浮动，视觉混乱
3. 可见音符范围不够 (C5 不够，需要到 G5)

**解决方案**:
- `NOTE_HEIGHT` 设为 15px (每半音)
- `centerMidi` 固定为 64 (E4)，不再跟随用户音高
- `visibleSemitones` 缓冲区增加到 +48
- Canvas 使用 `position: absolute; inset: 0` 填满容器

**相关文件**:
- `src/components/game/PitchVisualizer.tsx`

---

### 2026-01-20: 哼唱闯关 (SingMode) 实现
**功能**:
- 随机生成目标音高 (F3-C5)
- 实时音高检测匹配
- 进度条 (需保持 1.5 秒完成匹配)
- 成功后播放和弦 + 撒花特效
- 关卡递进

**相关文件**:
- `src/pages/SingMode.tsx`

---

### 初始功能
**首页 (Home)**:
- 三种模式卡片入口
- Neo-Brutalism 设计风格

**自由练习 (FreeMode)**:
- 实时音高检测 + 可视化
- 显示当前音高、音分偏差

**听音辨位 (QuizMode)**:
- 播放随机音符
- 用户点击钢琴键猜测
- 得分 + 连击系统

---

## 项目文件结构
```
src/
├── components/
│   ├── auth/
│   │   ├── AuthModal.tsx          # 登录/注册弹窗
│   │   ├── UserButton.tsx         # 用户按钮
│   │   ├── UserStatsModal.tsx     # 用户成绩弹窗
│   │   └── UserSettingsModal.tsx  # 用户设置弹窗
│   ├── game/
│   │   ├── Leaderboard.tsx        # 排行榜弹窗
│   │   ├── PianoKeyboard.tsx      # 钢琴键盘组件
│   │   ├── PitchVisualizer.tsx    # 音高可视化器
│   │   └── XPBar.tsx              # XP 进度条 (v2.0)
│   ├── layout/
│   │   └── TabLayout.tsx          # Tab 导航布局 (v2.0)
│   └── ui/
│       ├── Button.tsx             # 通用按钮
│       ├── Card.tsx               # 通用卡片
│       └── ShareButton.tsx        # 分享按钮
├── hooks/
│   ├── useAudioPlayer.ts          # 音频播放 (钢琴采样)
│   ├── usePitchDetector.ts        # 音高检测
│   └── useAudioContext.ts         # AudioContext 管理
├── lib/
│   ├── supabase.ts                # Supabase 客户端
│   ├── supabase-schema.sql        # 数据库 Schema (v1.0)
│   ├── supabase-schema-v2.sql     # 数据库扩展 Schema (v2.0)
├── pages/
│   ├── Home.tsx                   # 首页 (旧版)
│   ├── FreeMode.tsx               # 自由练习
│   ├── QuizMode.tsx               # 听音辨位
│   ├── SingMode.tsx               # 哼唱闯关
│   ├── Learn.tsx                  # 学习中心 (v2.0)
│   ├── Practice.tsx               # 练习场 (v2.0)
│   ├── Compete.tsx                # 竞技场 (v2.0)
│   ├── Profile.tsx                # 个人中心 (v2.0)
│   ├── SkillDetail.tsx            # 技能详情 (v2.0)
│   └── LessonPage.tsx             # 课程学习页 (v2.0)
├── store/
│   ├── useGameStore.ts            # 游戏状态管理
│   └── useUserStore.ts            # 用户状态管理
├── utils/
│   ├── musicTheory.ts             # 音乐理论工具函数
│   └── pitchDetection.ts          # 音高检测算法
├── App.tsx                        # 路由配置
├── main.tsx                       # 入口文件
└── index.css                      # 全局样式
```

---

## 重要技术决策

### 1. 音高检测
使用 `pitchfinder` 库的 YIN 算法，精度约 ±10 音分。
```typescript
// usePitchDetector.ts
const detector = Pitchfinder.YIN({ sampleRate });
```

### 2. 音频播放
- 全局单例 `AudioContext` 避免重复创建
- 播放前调用 `audioContext.resume()` 处理浏览器自动播放策略
- 停止当前音频再播放新音频，避免重叠

### 3. Canvas 可视化
- 使用 `requestAnimationFrame` 实现 60fps 动画
- 音高历史存储在 `historyRef` 中，绘制轨迹线
- 动态渲染音符网格线

### 4. 样式系统
Tailwind CSS 自定义配置:
```javascript
// tailwind.config.js
colors: {
  primary: '#7F5AF0',    // 紫色
  secondary: '#2CB67D',  // 绿色
  accent: '#FF8906',     // 橙色
  dark: '#16161a',       // 深色
  'light-bg': '#FFFFFE', // 背景色
}
```

---

## 已知问题 & 待优化

1. **音频延迟**: 首次播放采样可能有加载延迟 (已通过预加载缓解)
2. **低端设备**: Canvas 动画可能在低端手机上卡顿
3. **浏览器兼容**: 需要支持 Web Audio API 的现代浏览器

---

## 部署信息

**Git 分支**: master  
**自动部署**: GitHub 推送后 Vercel 自动构建  
**构建命令**: `npm run build`  
**输出目录**: `dist/`

---

*最后更新: 2026-02-03*
