import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { User, Flame, Star, Settings, LogOut, ChevronRight, Award, TrendingUp, NotebookTabs, Users } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { useTraining } from '../features/training/records';
import { bestScores, loadGoal } from '../features/training/plan';
import { useUserStore } from '../store/useUserStore';
import { AuthModal } from '../components/auth/AuthModal';
import { supabase } from '../lib/supabase';

const MotionDiv = motion.div as any;

// 预设头像（与 Settings 页面保持一致）
const PRESET_AVATARS: Record<number, { emoji: string; bg: string }> = {
  1: { emoji: '🎵', bg: 'from-primary to-secondary' },
  2: { emoji: '🎸', bg: 'from-red-500 to-orange-500' },
  3: { emoji: '🎹', bg: 'from-slate-700 to-slate-900' },
  4: { emoji: '🎤', bg: 'from-pink-500 to-rose-500' },
  5: { emoji: '🎺', bg: 'from-yellow-400 to-amber-500' },
  6: { emoji: '🥁', bg: 'from-orange-500 to-red-600' },
  7: { emoji: '🎻', bg: 'from-amber-600 to-yellow-700' },
  8: { emoji: '🎷', bg: 'from-indigo-500 to-purple-600' },
  9: { emoji: '🪕', bg: 'from-lime-500 to-green-600' },
  10: { emoji: '🎶', bg: 'from-cyan-500 to-blue-600' },
  11: { emoji: '🦊', bg: 'from-orange-400 to-amber-500' },
  12: { emoji: '🐱', bg: 'from-gray-400 to-gray-600' },
  13: { emoji: '🐶', bg: 'from-amber-400 to-yellow-600' },
  14: { emoji: '🐼', bg: 'from-slate-200 to-slate-400' },
  15: { emoji: '🦁', bg: 'from-amber-500 to-orange-600' },
  16: { emoji: '🐰', bg: 'from-pink-300 to-pink-500' },
  17: { emoji: '🦋', bg: 'from-blue-400 to-purple-500' },
  18: { emoji: '🌸', bg: 'from-pink-400 to-rose-400' },
  19: { emoji: '🌊', bg: 'from-cyan-400 to-blue-500' },
  20: { emoji: '🌙', bg: 'from-indigo-600 to-purple-800' },
  21: { emoji: '⭐', bg: 'from-yellow-300 to-amber-400' },
  22: { emoji: '🔥', bg: 'from-red-500 to-orange-500' },
  23: { emoji: '💎', bg: 'from-cyan-300 to-blue-500' },
  24: { emoji: '🎨', bg: 'from-purple-400 to-pink-500' },
  25: { emoji: '🚀', bg: 'from-slate-600 to-indigo-700' },
};

interface UserStats {
  totalXp: number;
  level: number;
  levelTitle: string;
  streak: number;
  longestStreak: number;
  skillsCompleted: number;
  lessonsCompleted: number;
  achievementsUnlocked: number;
}

export const Profile = () => {
  const navigate = useNavigate();
  const { user, profile, isGuest, signOut, guestData } = useUserStore();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [stats, setStats] = useState<UserStats>({
    totalXp: 0,
    level: 1,
    levelTitle: '音乐新手',
    streak: 0,
    longestStreak: 0,
    skillsCompleted: 0,
    lessonsCompleted: 0,
    achievementsUnlocked: 0,
  });
  const [, setLoading] = useState(true);

  useEffect(() => {
    let stale = false;
    const loadUserStats = async () => {
      // 用 user 来判断是否登录，而不是 isGuest
      if (!user) {
        // 访客使用本地数据
        setStats({
          totalXp: (guestData.quizHighScore || 0) + (guestData.singHighScore || 0),
          level: 1,
          levelTitle: '音乐新手',
          streak: 0,
          longestStreak: 0,
          skillsCompleted: 0,
          lessonsCompleted: 0,
          achievementsUnlocked: 0,
        });
        setLoading(false);
        return;
      }

      try {
        // 加载 XP
        const { data: xpData, error: xpError } = await supabase
          .from('user_xp')
          .select('total_xp, current_level')
          .eq('user_id', user.id)
          .maybeSingle();

        if (xpError) throw xpError;

        // 加载等级称号
        let levelTitle = '音乐新手';
        if (xpData?.current_level) {
          const { data: levelData } = await supabase
            .from('level_config')
            .select('title')
            .lte('level', xpData.current_level)
            .order('level', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (levelData) levelTitle = levelData.title;
        }

        // 加载打卡
        const { data: streakData } = await supabase
          .from('user_streaks')
          .select('current_streak, longest_streak')
          .eq('user_id', user.id)
          .maybeSingle();

        // 加载技能完成数
        const { count: skillsCount } = await supabase
          .from('user_skill_progress')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('status', 'completed');

        // 加载课程完成数
        const { count: lessonsCount } = await supabase
          .from('user_lesson_progress')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('status', 'completed');

        // 加载成就数
        const { data: earned } = await supabase.from('user_achievements')
          .select('achievement_id, achievements!inner(condition_type)').eq('user_id', user.id)
          .in('achievements.condition_type', ['lessons_completed', 'skills_completed', 'streak_days', 'level', 'total_xp']);
        const achievementsCount = earned?.length;
        if (stale) return;
        setStats({
          totalXp: xpData?.total_xp || 0,
          level: xpData?.current_level || 1,
          levelTitle,
          streak: streakData?.current_streak || 0,
          longestStreak: streakData?.longest_streak || 0,
          skillsCompleted: skillsCount || 0,
          lessonsCompleted: lessonsCount || 0,
          achievementsUnlocked: achievementsCount || 0,
        });
      } catch (err) {
        console.error('[Profile] Error loading stats:', err);
      } finally {
        if (!stale) setLoading(false);
      }
    };
    void loadUserStats();
    return () => { stale = true; };
  }, [user, guestData]);

  const handleSignOut = async () => {
    await signOut();
  };

  const displayName = profile?.username || user?.email?.split('@')[0] || '访客用户';

  // 渲染头像
  const renderAvatar = () => {
    const avatarUrl = profile?.avatar_url;
    
    if (avatarUrl?.startsWith('preset:')) {
      const presetId = parseInt(avatarUrl.replace('preset:', ''));
      const preset = PRESET_AVATARS[presetId];
      if (preset) {
        return (
          <div className={`w-full h-full bg-gradient-to-br ${preset.bg} flex items-center justify-center`}>
            <span className="text-5xl">{preset.emoji}</span>
          </div>
        );
      }
    }
    
    if (avatarUrl && !avatarUrl.startsWith('preset:')) {
      return (
        <img 
          src={avatarUrl} 
          alt="头像" 
          className="w-full h-full object-cover"
        />
      );
    }
    
    return (
      <div className="w-full h-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
        <User className="w-12 h-12 text-white" />
      </div>
    );
  };

  // 未登录时显示大的登录提示卡片
  if (isGuest) {
    return <>
      <GuestPanel onLogin={() => setShowAuthModal(true)} />
      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
    </>;
  }

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto">
      {/* Profile Header */}
      <MotionDiv
        initial={{ opacity: 0, y: 20, rotate: -1 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
      >
        <Card className="!p-6 mb-6 relative overflow-hidden">
          {/* Decorative elements */}
          <div className="absolute -top-8 -right-8 w-32 h-32 bg-secondary rounded-full border-3 border-dark opacity-10" />
          <div className="absolute -bottom-4 -left-4 w-20 h-20 bg-accent rounded-full border-3 border-dark opacity-10" />
          
          <div className="relative z-10">
            <div className="flex items-center gap-5">
              {/* Avatar */}
              <MotionDiv 
                whileHover={{ rotate: 5, scale: 1.05 }}
                className="w-24 h-24 rounded-2xl overflow-hidden border-3 border-dark shadow-neo flex-shrink-0"
              >
                {renderAvatar()}
              </MotionDiv>
              
              {/* Info */}
              <div className="flex-1">
                <h1 className="text-2xl md:text-3xl font-black text-dark">{displayName}</h1>
                <div className="flex items-center gap-2 mt-2">
                  <span className="px-3 py-1 bg-primary text-white font-black text-sm rounded-full border-2 border-dark shadow-neo-sm">
                    Lv.{stats.level}
                  </span>
                  <span className="text-slate-500 font-bold">{stats.levelTitle}</span>
                </div>
              </div>
            </div>

            {/* XP Progress */}
            <div className="mt-6 bg-slate-50 rounded-xl p-4 border-2 border-dark">
              <div className="flex justify-between text-sm mb-2">
                <span className="font-black text-slate-600">经验值</span>
                <span className="font-black text-primary">{stats.totalXp} XP</span>
              </div>
              <div className="h-4 bg-white rounded-full overflow-hidden border-2 border-dark">
                <MotionDiv 
                  className="h-full bg-gradient-to-r from-secondary to-primary rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, (stats.totalXp % 500) / 5)}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>
          </div>
        </Card>
      </MotionDiv>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        {[
          { icon: Flame, value: stats.streak, label: '连续打卡', color: 'bg-accent', iconColor: 'text-white' },
          { icon: Star, value: stats.skillsCompleted, label: '完成技能', color: 'bg-primary', iconColor: 'text-white' },
          { icon: TrendingUp, value: stats.lessonsCompleted, label: '完成课程', color: 'bg-secondary', iconColor: 'text-white' },
          { icon: Award, value: stats.achievementsUnlocked, label: '解锁成就', color: 'bg-yellow-400', iconColor: 'text-dark' },
        ].map((stat, index) => (
          <MotionDiv
            key={stat.label}
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.1 + index * 0.05 }}
            whileHover={{ scale: 1.02, rotate: 1 }}
            className="h-full"
          >
            <Card className="!p-5 text-center hover:shadow-neo-lg transition-all h-full flex flex-col items-center justify-center">
              <div className={`w-14 h-14 ${stat.color} rounded-2xl mx-auto mb-3 flex items-center justify-center border-3 border-dark shadow-neo-sm`}>
                <stat.icon className={`w-7 h-7 ${stat.iconColor}`} />
              </div>
              <p className="text-3xl font-black text-dark">{stat.value}</p>
              <p className="text-sm font-bold text-slate-500 mt-1">{stat.label}</p>
            </Card>
          </MotionDiv>
        ))}
      </div>

      {/* Menu Items */}
      <div className="space-y-3">
        {[
          { icon: NotebookTabs, label: '错音本与周报', color: 'text-primary', onClick: () => navigate('/notebook') },
          { icon: Users, label: '我的好友', color: 'text-secondary', onClick: () => navigate('/friends') },
          { icon: Award, label: '我的成就', color: 'text-yellow-500', onClick: () => navigate('/achievements') },
          { icon: TrendingUp, label: '能力分析', color: 'text-primary', onClick: () => navigate('/stats') },
          { icon: Settings, label: '设置', color: 'text-slate-500', onClick: () => navigate('/settings') },
        ].map((item, index) => (
          <MotionDiv
            key={item.label}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 + index * 0.05 }}
            whileHover={{ x: 4 }}
            whileTap={{ scale: 0.98 }}
          >
            <Card 
              className="!p-4 flex items-center gap-4 cursor-pointer hover:shadow-neo-lg transition-all"
              onClick={item.onClick}
            >
              <div className="p-2 bg-slate-100 rounded-xl border-2 border-dark">
                <item.icon className={`w-5 h-5 ${item.color}`} />
              </div>
              <span className="flex-1 font-black text-dark">{item.label}</span>
              <ChevronRight className="w-5 h-5 text-slate-400" />
            </Card>
          </MotionDiv>
        ))}

        {/* Logout */}
        <MotionDiv
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.4 }}
          whileHover={{ x: 4 }}
          whileTap={{ scale: 0.98 }}
        >
          <Card 
            className="!p-4 flex items-center gap-4 cursor-pointer hover:!bg-red-50 hover:!border-red-300 transition-all"
            onClick={handleSignOut}
          >
            <div className="p-2 bg-red-100 rounded-xl border-2 border-red-300">
              <LogOut className="w-5 h-5 text-red-500" />
            </div>
            <span className="flex-1 font-black text-red-500">退出登录</span>
          </Card>
        </MotionDiv>
      </div>

      {/* Auth Modal */}
      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
    </div>
  );
};


function GuestPanel({onLogin}: {onLogin: () => void}) {
  const records = useTraining('guest');
  const data = useUserStore(state => state.guestData);
  const completed = bestScores(records).size;
  const goal = loadGoal('guest');
  const links = [
    ['/notebook', '错音本与周报', '回听错题，查看这周的练习'],
    ['/learn', '今日计划', '每天约 ' + goal.minutes + ' 分钟'],
    ['/onboarding', '测一测起点', '用 5 道题挑选适合你的课程'],
    ['/challenge-30', '30 天挑战', '继续挑战，或导出挑战进度'],
  ];
  return (
    <section className="mx-auto max-w-2xl px-4 py-7 md:py-12">
      <h1 className="mb-5 text-2xl font-bold text-dark">我的练习</h1>
      <div className="rounded-3xl bg-[#312462] p-6 text-white">
        <p className="text-sm text-[#dbd4fa]">访客 · 当前浏览器</p>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {[[completed, '已通过课程'], [data.quizHighScore || '—','听音最高分'], [data.singHighScore || '—','哼唱最高分']].map(([value,label])=>
            <div key={label}><b className="block text-3xl">{value}</b><span className="text-xs text-[#ddd7f8]">{label}</span></div>
          )}
        </div>
      </div>
      <div className="my-5 divide-y divide-slate-100 rounded-3xl border border-[#e7e4f6] bg-white px-5">
        {links.map(([url,title,desc])=><Link key={url} to={url} className="flex items-center justify-between gap-2 py-4 hover:text-primary">
          <span><b>{title}</b><small className="mt-1 block text-sm text-slate-500">{desc}</small></span><ChevronRight size={18}/>
        </Link>)}
      </div>
      <p className="mb-4 text-sm leading-6 text-slate-600">访客课程进度和错音只保存在此浏览器，清除网站数据后会丢失。登录后会使用独立的账号记录。</p>
      <button className="solid-action w-full" onClick={onLogin}>登录 / 注册</button>
    </section>
  );
}
