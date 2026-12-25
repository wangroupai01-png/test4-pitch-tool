# Melody Challenger

面向音乐爱好者的游戏化音感与音准训练应用。支持听音辨位、实时音高反馈、哼唱闯关、课程技能树、智能复习和成长记录。

[打开学习中心](https://www.melodychallenger.com/learn) · [试听第一课](https://www.melodychallenger.com/lesson/single_note_1_l1?plan=1) · [查看训练记录](https://www.melodychallenger.com/notebook)

## 第一次使用

- 无需注册。点琴键试听，直接进入第一课，或先做五道听力小测。每天可以安排约 5、10 或 15 分钟的练习。
- 在「认识中央C」中比较两个音，完成两次不计分示范，再听六道独立题。答错时可以分别回听自己的选择和正确答案。
- 返回今日计划可只练错音。错音本保留最近七天和上一个七天的练习情况。订正不会重复解锁课程或获得课程奖励。
- 12 组技能共 51 节课。另有 30 天挑战，每天约 8 分钟，进度可在挑战页手动导出和导入。

访客课程成绩、错音、周报与挑战按浏览器保存。不同账号各自独立，清除网站数据会移除本机记录。挑战文件只包含挑战进度。登录账号的云端课程进度与奖励以服务端确认为准。

## 本地运行

需要 Node.js 24。

```bash
npm ci --ignore-scripts
npm run dev
```

应用默认连接生产 Supabase。开发验证请使用隔离账号或接口替身，避免写入生产数据。应用内置公开课程，网络不稳定时可用基础音色继续练习。登录、云端进度和在线竞技需要联网。

## 质量检查

```bash
npm run check
npm audit --omit=dev --audit-level=high
npm run backup:verify
```

`npm run check` 依次运行 Lint、单元测试和生产构建。推送到 `master` 或创建 Pull Request 时，GitHub Actions 会执行相同门禁。

## 技术结构

- React 19 + TypeScript + Vite
- Tailwind CSS + Framer Motion
- Zustand + Supabase（authenticated RPC 原子结算）
- Web Audio API 音高检测
- Vitest 回归测试
- Vite PWA / Workbox

主要目录：

```text
src/components/  界面与游戏组件
src/hooks/       音频和音高生命周期
src/pages/       路由页面
src/store/       用户与游客状态
src/utils/       音乐、复习和业务算法
src/lib/         Supabase 配置与数据库脚本
src/services/    受控结算与后端访问边界
work/logs/       开发与验证记录
```

## 发布与回滚

Vercel 通过 GitHub 集成监听 `master` 并部署到生产环境。发布前必须确保 `npm run check` 和生产依赖审计通过。

当前稳定性重启前的回滚点：

```bash
git checkout 3e00445d8d4685d9cd8f8f482728e8967f3e6e90
```

数据库脚本位于 `src/lib/`。不要把登录账号、密码、服务端密钥或访问令牌写入仓库。浏览器端 Supabase anon key 是公开客户端标识，数据安全必须由 RLS 和服务端函数保证。

课程配置快照与恢复顺序见 `backups/README.md`。用户身份和进度不进入 Git，依赖 Supabase 平台备份或 `backups/private/` 中受控的本地加密导出。
