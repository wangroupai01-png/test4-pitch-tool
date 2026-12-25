# 🏷️ 版本历史记录

本文件记录项目的重要版本节点，便于随时回滚到指定版本。

---

## 如何回滚到指定版本

```powershell
# 查看所有标签
git tag -l

# 回滚到指定标签（只查看，不影响当前代码）
git checkout <标签名>

# 基于某个标签创建新分支继续开发
git checkout -b new-branch <标签名>

# 强制回滚 master 到某个标签（谨慎使用！）
git checkout master
git reset --hard <标签名>
git push origin master --force
```

---

## 版本列表

### v3.5.0 (2026-12-25)

- 学习中心提供试听键盘、五题起点测评、每日计划、按本机记录更新的错音本与周报。访客可续课。
- 课程使用公开快照并在后台更新。补齐 34 节课的讲解，6 节单一答案课程改为示范后混合辨认，独立测验先听再答。
- 限时训练等待声音启动，音色迟到时使用基础音。音准精修继承课程标准，视唱可逐音回看与复练。
- 练习场增加三键听辨和哼唱试音。30 天挑战支持手动备份进度，访客可进入每日挑战。
- 沿用原云端结算与认证，不需要数据库迁移。本机练习记录和挑战进度按访客或账号隔离。

### v3.4.1 (2026-12-25)

修复课程判题、练习计时与录音，完善每日挑战、好友 PK 和 30 天进度保存。统计使用真实学习记录，补充账号恢复与异常重试。沿用现有数据库结构。

### v3.4.0-30-day-challenge (2026-09-15)
**状态**: ✅ 30 天主训练线第一版

- 新增 30 天递进内容地图：单音、音程、模唱、和弦、旋律
- 每天统一为热身、新内容、专项练习、今日挑战、收藏奖励
- 第 2 周连续播放双音并判断音程；第 3 周使用麦克风真实检测模唱；第 4 周播放和弦与旋律
- 今日挑战需达到 60% 才能领取奖励
- 一天只开放一课，完成后下一自然日解锁
- 7 天成长报告只使用真实答题次数与正确率
- 学习中心增加“继续今日训练”主入口
- 本地浏览器持久化进度；尚未承诺跨设备云同步

### v3.3.2-pre-pilot (2026-09-15)
**状态**: ✅ 小规模试用前收尾

- PWA 新版本改为显式提示更新，不再让已打开页面长期停留旧 bundle
- 导航缓存有效期从 1 天缩短为 1 小时
- 修复音高可视化 RAF、录音 URL、课程与哼唱计时器的卸载清理
- 修复登录/游客切换时最高分旧闭包
- Hook warning 从 21 降至 10，剩余为低风险首次加载函数
- 增加公开课程配置快照、校验脚本和恢复手册
- 已向曾泄露密码的测试账号发送密码恢复邮件；需在邮箱内完成重置

### v3.3-backend-hardening (2026-09-15)
**状态**: ✅ 服务端事务结算完成，等待生产客户端验证后收紧旧写策略

**安全与架构**:
- 课程、每日挑战、普通游戏、PK、打卡和成就结算迁移到 authenticated RPC
- 奖励金额从课程/成就表或服务端常量读取，不再接受客户端 XP
- 课程进度、首次奖励、技能完成与后续解锁在同一数据库事务完成
- 匿名角色在数据库权限层禁止执行结算 RPC
- 游客本地课程计数不再直接兑换 XP
- `LessonPage` 移除约 300 行持久化与解锁代码
- CI 增加受保护表直写与 RPC 权限架构守卫

**证据边界**:
- RPC 已通过真实数据库 BEGIN/ROLLBACK 语法与幂等性演练
- 分数仍由浏览器提交；强反作弊需要后续引入服务端题目会话与签名事件

### v3.2-stability-relaunch (2026-09-15)
**状态**: ✅ 本地质量门禁与浏览器核心路径通过

**稳定性改进**:
- 认证初始化改为幂等监听，修复游客登录后数据同步时序
- 音高检测限制为约 30 次/秒并收窄搜索范围，降低移动端负载
- 麦克风增加等待态、权限错误和 10 秒超时，迟到音频流自动释放
- 听音与哼唱成绩改为整局只增加一次游戏次数
- Supabase 不可用时提供核心练习兜底，移除开发者式错误文案
- 增加应用级错误边界，页面按路由懒加载
- 移除首屏钢琴采样预加载，修正 PWA 数据写入重放风险

**工程质量**:
- 增加 Vitest、17 项算法回归测试和 GitHub Actions 质量门禁
- 生产依赖 high/critical 漏洞归零
- 最大应用包由约 831 kB 降至约 266 kB
- 移除仓库中的明文测试登录凭据

**回滚命令**:
```powershell
git checkout 3e00445d8d4685d9cd8f8f482728e8967f3e6e90
```

### v3.1-bugfix (2026-02-04)
**状态**: ✅ Bug 修复完成

**修复内容**:
- 🔧 **新手引导循环**: 完成引导后正确跳转到学习中心
- 🔧 **登录弹窗消失**: 弹窗只能通过按钮关闭，不会自动消失
- 🔧 **设置保存失败**: 添加 onConflict 参数修复 upsert
- 🔧 **退出登录失败**: 添加错误处理确保状态清除
- 🔧 **游客数据同步**: 注册登录后同步游客 XP

**踩坑总结**:
- upsert 必须指定 onConflict (重复犯错)
- 异步函数必须有 try-catch
- 状态同步需覆盖 localStorage + Zustand + 数据库

**影响文件**:
- `src/App.tsx` - GuestOnboardingCheck 简化
- `src/pages/Onboarding.tsx` - 调用 setOnboardingCompleted
- `src/pages/Settings.tsx` - 添加 onConflict
- `src/pages/LessonPage.tsx` - 弹窗时禁用按钮
- `src/components/auth/LoginPrompt.tsx` - 提高 z-index
- `src/store/useUserStore.ts` - signOut 错误处理 + syncGuestDataToCloud 扩展

**回滚命令**:
```powershell
git checkout v3.0-friends-system
```

---

### v3.0-friends-system (2026-01-28)
**状态**: ✅ 开发完成

**新增功能**:
- 👥 **好友系统**: 搜索并添加好友
- 📩 **好友请求**: 发送/接受/拒绝好友请求
- ⚔️ **好友PK**: 向好友发起听音PK挑战
- 🏆 **PK结果**: 实时对战，比拼得分

**功能特点**:
- 用户名搜索好友
- 好友列表展示XP和等级
- PK挑战生成相同题目
- 24小时挑战过期机制
- 胜负平局判定

**数据库更新**:
需要运行: `src/lib/add-friends-system.sql`

**影响文件**:
- 新增: `src/lib/add-friends-system.sql`
- 新增: `src/utils/friendService.ts`
- 新增: `src/pages/FriendPK.tsx`
- 更新: `src/pages/Friends.tsx`
- 更新: `src/pages/Compete.tsx`
- 更新: `src/App.tsx`

**回滚命令**:
```powershell
git checkout v2.9-league-system
```

---

### v2.9-league-system (2026-01-28)
**状态**: ✅ 验收通过

**新增功能**:
- 🏆 **成长等级系统**: 基于累计XP自动晋级，无需等待
- 📊 **6个等级**: 青铜 → 白银 → 黄金 → 钻石 → 大师 → 传奇
- 📈 **全服排行榜**: 实时查看与其他玩家的XP对比
- ⬆️ **即时晋级**: 累计XP达标自动晋级，单人也能玩
- 🎁 **XP加成**: 等级越高，学习获得的XP加成越多

**等级晋升条件**:
| 等级 | 图标 | 累计XP | XP加成 |
|------|------|--------|--------|
| 青铜 | 🥉 | 0 | ×1.0 |
| 白银 | 🥈 | 500 | ×1.1 |
| 黄金 | 🥇 | 2,000 | ×1.2 |
| 钻石 | 💎 | 5,000 | ×1.3 |
| 大师 | 👑 | 15,000 | ×1.5 |
| 传奇 | 🏆 | 50,000 | ×2.0 |

**设计改进** (v2.9.1):
- 从"分组竞赛"改为"个人晋级"，单人也有意义
- 基于现有 profiles.total_xp 计算等级
- 全服排行榜显示真实玩家

**新增/修改文件**:
- `src/pages/League.tsx` - 成长等级页面
- `src/utils/leagueService.ts` - 等级服务
- `src/lib/add-league-system.sql` - 数据库架构（可选执行）

**回滚命令**:
```powershell
git checkout v2.8-pwa-offline
```

---

### v2.8-pwa-offline (2026-01-28)
**状态**: ✅ 验收通过

**新增功能**:
- 📱 **PWA 离线支持**: 应用可安装到桌面/手机，支持离线使用
- 🚀 **智能缓存策略**: 首次加载后，后续访问几乎秒开
- 🎵 **音频采样缓存**: 音色文件缓存 60 天，无需重复下载
- 📡 **API 请求缓存**: Supabase 数据缓存 5 分钟，离线时使用缓存

**缓存策略**:
| 资源类型 | 策略 | 缓存时间 |
|---------|------|---------|
| JS/CSS/图片 | CacheFirst | 30 天 |
| 音频采样 | CacheFirst | 60 天 |
| Supabase API | NetworkFirst | 5 分钟 |
| 页面导航 | NetworkFirst | 1 天 |

**技术实现**:
- vite-plugin-pwa + Workbox
- Service Worker 自动注册和更新
- 支持添加到主屏幕

**修改文件**:
- `vite.config.ts` - PWA 配置
- `package.json` - 新增 vite-plugin-pwa 依赖

**回滚命令**:
```powershell
git checkout v2.7.2-theory-and-optimizations
```

---

### v2.7.2-theory-and-optimizations (2026-01-28)
**状态**: ✅ 验收通过

**新增功能**:
- 📚 **课程理论模块**: 课程开始前展示理论知识，包含音频示例和要点
- ⚡ **音色加载优化**: 加载速度提升 10 倍（5个核心音符 + jsDelivr CDN）
- 📊 **加载进度条**: 切换音色时显示加载进度
- 🎛️ **音色选择器集中**: 只保留在经验条和设置页面

**Bug 修复**:
- 🔧 竞技场每日挑战角标重叠问题

**技术实现**:
- TheorySection 组件支持 Markdown 内容和音频示例
- 预加载核心音符（C4-C5），其他音符按需加载
- 使用 jsDelivr CDN 替代 GitHub Pages

**新增文件**:
- `src/components/game/TheorySection.tsx` - 理论展示组件
- `src/lib/add-theory-content.sql` - 理论内容 SQL（需手动执行）

**修改文件**:
- `src/hooks/useAudioPlayer.ts` - 音色加载优化
- `src/components/ui/InstrumentSelector.tsx` - 加载进度条
- `src/pages/LessonPage.tsx` - 集成理论模块
- `src/pages/Compete.tsx` - 修复角标重叠
- 8 个页面移除冗余的音色选择器

**回滚命令**:
```powershell
git checkout v2.7.1-login-prompt
```

---

### v2.7.1-login-prompt (2026-01-28)
**状态**: ✅ 验收通过

**新增功能**:
- 🔔 **渐进式登录引导**: 游客完成课程后温和引导登录
- 💡 **智能触发时机**: 每完成2课显示一次，每日最多2次
- 🎯 **多场景触发**: 课程完成、复习中心、竞技场、排行榜
- 🎨 **精美弹窗设计**: 根据场景展示不同引导文案和图标

**技术实现**:
- localStorage 记录游客课程完成数
- 防止过度打扰的频率控制机制
- 登录弹窗与引导弹窗无缝衔接

**修改文件**:
- `src/components/auth/LoginPrompt.tsx` - 登录引导组件（新建）
- `src/pages/LessonPage.tsx` - 课程完成后触发引导
- `src/pages/Review.tsx` - 复习中心登录引导
- `src/pages/Compete.tsx` - 竞技场登录引导

**回滚命令**:
```powershell
git checkout v2.7-onboarding
```

---

### v2.7-onboarding (2026-01-28)
**状态**: ✅ 验收通过

**新增功能**:
- 🎯 **新用户引导系统**: 多步骤引导流程，包含能力测试和目标设定
- 📊 **能力测试定级**: 5道题测试，自动匹配 beginner/intermediate/advanced
- 🎯 **每日目标设定**: 5/10/15/20分钟可选
- 🏷️ **全局经验条**: 所有页面顶部显示，登录用户显示等级/XP/连续天数
- 👤 **游客引导登录**: 游客看到灰色等级徽章和登录按钮

**优化改进**:
- 🔄 **智能引导判断**: 老用户/已引导游客自动跳过
- 💾 **游客引导同步**: 游客完成引导后登录自动同步数据
- ⚡ **数据自动刷新**: 页面可见性变化时自动刷新XP和进度

**数据库更新**:
需运行: `src/lib/add-onboarding.sql`

**修改文件**:
- `src/pages/Onboarding.tsx` - 引导流程页面（新建）
- `src/lib/add-onboarding.sql` - 引导系统数据库（新建）
- `src/App.tsx` - 全局经验条、引导路由
- `src/components/game/XPBar.tsx` - 游客显示、登录按钮
- `src/components/auth/AuthModal.tsx` - 引导跳转
- `src/store/useUserStore.ts` - 引导状态管理
- `src/pages/SkillDetail.tsx` - 数据刷新优化

**回滚命令**:
```powershell
git checkout v2.7-onboarding
```

---

### v2.6-instruments-analytics (2026-01-30)
**状态**: ✅ 验收通过

**新增功能**:
- 🎹 **多乐器音色**: 16种乐器可选（钢琴、吉他、小提琴、长笛、萨克斯等）
- 🎵 **全局乐器选择器**: 经验条右侧显示，点击切换乐器
- 🎶 **动听试听旋律**: C-E-G-高C 分解大三和弦
- 📊 **能力分析增强**: 新增音符热力图、薄弱点分析、30天趋势图
- 📈 **三标签页设计**: 总览、音符热力图、进步趋势

**优化改进**:
- 🔊 大幅提升乐器音量（提升150%）
- ⚡ 优化乐器加载逻辑，先预加载再播放避免卡顿
- 💾 乐器偏好自动保存到本地

**修改文件**:
- `src/hooks/useAudioPlayer.ts` - 多乐器支持
- `src/components/ui/InstrumentSelector.tsx` - 乐器选择器组件（新建）
- `src/components/game/XPBar.tsx` - 集成乐器选择器
- `src/pages/Stats.tsx` - 能力分析增强
- `src/pages/Settings.tsx` - 乐器设置
- 多个页面添加乐器选择器

**数据库更新**（可选）:
- `src/lib/add-note-stats.sql` - 音符统计表

**回滚命令**:
```powershell
git checkout v2.5-social-advanced
```

---

### v2.5-social-advanced (2026-01-28)
**状态**: ✅ 验收通过

**新增功能**:
- 👥 **好友系统**: 搜索添加好友、接受/拒绝请求、好友列表
- ⚔️ **好友PK**: 向好友发起挑战，对战模式
- 🎼 **专业篇课程**: 复杂音程识别（增减音程、复合音程）
- 🎹 **七和弦训练**: 大七、小七、属七、减七、半减七和弦
- 📝 **旋律听写**: 3-5音符短旋律听记练习
- 🎤 **专业视唱**: 大跳音程、变化音演唱训练

**修复问题**:
- 🐛 修复技能详情页和成就页 header 层级问题（滚动时被内容遮挡）
- 🐛 优化头像上传错误提示，添加详细错误信息
- 📄 新增 Storage RLS 配置脚本

**修改文件**:
- `src/pages/Friends.tsx` - 好友系统页面（新建）
- `src/pages/Profile.tsx` - 添加好友入口
- `src/pages/LessonPage.tsx` - 扩展课程类型支持
- `src/pages/SkillDetail.tsx` - 修复 header z-index
- `src/pages/Achievements.tsx` - 修复 header z-index
- `src/pages/Settings.tsx` - 优化头像上传错误提示
- `src/App.tsx` - 新增路由
- `src/lib/add-friends-system.sql` - 好友系统数据库
- `src/lib/add-advanced-skills.sql` - 专业课程数据
- `src/lib/setup-storage.sql` - Storage RLS 配置（新建）

**数据库更新**:
需要运行以下 SQL:
- `src/lib/add-friends-system.sql`
- `src/lib/add-advanced-skills.sql`
- `src/lib/setup-storage.sql` (在创建 avatars bucket 后运行)

**回滚命令**:
```powershell
git checkout v2.4-practice-enhance
```

---

### v2.4-practice-enhance (2026-01-28)
**状态**: ✅ 验收通过

**新增功能**:
- 🎤 **录音回放**: 自由哼唱模式可录制并回放声音
- 🎯 **目标音辅助线**: 可视化器中显示目标音参考线
- 🛠️ **技能道具**: 哼唱闯关新增跳过/提示/重置道具
- 📋 **协作规范**: 开发规则文档和项目状态总览
- 🧪 **测试技能**: 自动化网站功能测试 Skill

**修复问题**:
- 🐛 修复录音回放时长始终显示为 0 的 bug
- 🐛 修复多个 TypeScript 类型定义错误

**修改文件**:
- `src/pages/FreeMode.tsx` - 录音功能、目标音UI、时长修复
- `src/pages/SingMode.tsx` - 道具系统
- `src/pages/LessonPage.tsx` - 类型定义修复
- `src/hooks/usePitchDetector.ts` - 暴露 mediaStream
- `.cursor/rules/development-workflow.mdc` - 开发规范 + 自动化测试
- `.cursor/skills/test-melody-webapp/` - 测试技能

**回滚命令**:
```powershell
git checkout v2.3-phase5
```

---

### v2.3-phase5 (2026-01-26)
**状态**: ✅ Phase 5 完成 - 内容扩展

**新增功能**:
- ⚡ **快速识音**: 限时挑战模式，2-5秒内识别音符
- 🎵 **音程进阶**: 六度、七度、三全音等高级音程课程
- 🎤 **音准精修**: 高难度哼唱，更小容差，音程跳跃
- 🎹 **和弦入门**: 大三和弦、小三和弦识别训练
- ⏱️ **限时模式**: 支持倒计时UI，超时自动判错
- 📚 **18节新课程**: 进阶篇完整课程内容

**数据库更新** (需要运行):
- `src/lib/add-intermediate-skills.sql` - 进阶篇技能和课程

**回滚命令**:
```powershell
git checkout v2.3-phase5
```

---

### v2.2-phase4 (2026-01-26)
**状态**: ✅ Phase 4 完成 - 智能学习系统

**新增功能**:
- 🧠 **SM-2 间隔重复算法**: 智能计算复习时间
- 📅 **复习计划**: 自动为完成的课程生成复习计划
- 📊 **薄弱点分析**: 记录答题统计，识别需要加强的内容
- 🔔 **复习中心**: `/review` 页面展示待复习内容

**修复问题**:
- 🔓 修复技能解锁逻辑: 现在正确解锁所有以当前技能为前置条件的技能
- ⚡ 缩短缓存时间从5分钟到30秒，加快数据更新
- 🔄 完成课程后立即清除缓存
- 📍 复习入口始终显示在学习页面

**数据库更新** (需要运行):
- `src/lib/add-review-system.sql` - 复习系统表和统计表

**回滚命令**:
```powershell
git checkout v2.2-phase4
```

---

### v2.1-phase2 (2026-01-25)
**状态**: ✅ Phase 2 完成 - 激励系统

**新增功能**:
- 🏆 **成就系统**: 17种成就，自动检测解锁，弹窗动画
- 📋 **成就页面**: `/achievements` 展示所有成就和解锁进度
- 🔥 **连续打卡**: 完成课程自动更新打卡记录
- ⚔️ **每日挑战**: `/daily-challenge` 完整实现，每日随机题目，+50 XP
- ⬆️ **升级动效**: 升级时全屏动画 + canvas-confetti 撒花特效
- 🎵 **音程课程**: 支持音程类型题目（播放两个音符，识别音程）
- 📚 **课程卡片**: 技能详情页添加「更多课程敬请期待」占位卡片

**数据库更新** (需要运行以下 SQL):
- `src/lib/add-interval-lessons.sql` - 音程基础 5 节课程
- `src/lib/add-achievements-data.sql` - 17 种成就数据
- `src/lib/add-daily-challenge-table.sql` - 每日挑战分数表

**回滚命令**:
```powershell
git checkout v2.1-phase2
```

---

### v2.0-phase1 (2026-01-23)
**状态**: ✅ Phase 1 完成 - 学习系统基础

**包含功能**:
- 📱 底部 Tab 导航布局 (学习/练习/竞技/我的)
- 🌳 技能树页面 UI (按类别分组，进度显示)
- 📖 课程学习流程 (技能详情 → 课程列表 → 答题界面)
- ⭐ XP 经验值系统 (获取/显示/等级计算)
- 📊 等级进度条显示
- 💾 数据库扩展 Schema

**回滚命令**:
```powershell
git checkout v2.0-phase1
```

---

### v1.0-stable (2026-01-23)
**状态**: ✅ 基础功能完成，稳定可用

**包含功能**:
- 🏠 首页：三种模式入口
- 🎹 自由练习：实时音高检测 + 可视化
- 🎧 听音辨位：随机音符 + 钢琴键盘猜测 + 得分系统
- 🎤 哼唱闯关：目标音高 + 进度匹配 + 关卡递进
- 👤 用户系统：邮箱登录/注册 (Supabase)
- 🏆 排行榜：全服玩家分数排名
- ⚙️ 设置：昵称编辑
- 📱 移动端适配

**技术栈**:
- React 18 + TypeScript + Vite
- Tailwind CSS (Neo-Brutalism 风格)
- Supabase (认证 + 数据库)
- Web Audio API + Salamander Piano 采样
- YIN 音高检测算法

**回滚命令**:
```powershell
git checkout v1.0-stable
```

---

## 分支说明

| 分支名 | 用途 | 状态 |
|--------|------|------|
| `master` | 生产环境，自动部署到 Vercel | 稳定 |

---

*最后更新: 2026-01-30 v2.6*
