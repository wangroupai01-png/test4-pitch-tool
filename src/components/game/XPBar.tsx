import { useState, useEffect } from 'react';
import { Flame, LogIn, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useUserStore } from '../../store/useUserStore';
import { InstrumentSelector } from '../ui/InstrumentSelector';
import { AuthModal } from '../auth/AuthModal';
import { MainNav } from '../layout/TabLayout';

export const Brand = () => (
  <Link className="mc-brand" to="/learn" aria-label="Melody Challenger 学习中心">
    <img src="/mark.svg" width="38" height="38" alt="" />
    <span>
      Melody <b>Challenger</b>
    </span>
  </Link>
);

export const XPBar = () => {
  const { user, isGuest } = useUserStore();
  const [auth, setAuth] = useState(false);
  const [xp, setXp] = useState<{ id: string; level: number; streak: number; total: number; next?: number }>();
  useEffect(() => {
    if (!user) return;
    let current = 0;
    const update = async () => {
      const version = ++current;
      try {
        const [profile, streak] = await Promise.all([
          supabase.from('user_xp').select('total_xp,current_level').eq('user_id', user.id).maybeSingle(),
          supabase.from('user_streaks').select('current_streak').eq('user_id', user.id).maybeSingle(),
        ]);
        if (current !== version || profile.error) return;
        const level = profile.data?.current_level ?? 1;
        const info = {
          id: user.id,
          level,
          streak: streak.data?.current_streak ?? 0,
          total: profile.data?.total_xp ?? 0,
        };
        setXp(info);
        const next = await supabase
          .from('level_config')
          .select('required_xp')
          .eq('level', level + 1)
          .maybeSingle();
        if (version === current && next.data) setXp({ ...info, next: next.data.required_xp });
      } catch {
        /* Keep the last confirmed score for this account. */
      }
    };
    void update();
    window.addEventListener('focus', update);
    window.addEventListener('mc:xp-updated', update);
    return () => {
      current++;
      window.removeEventListener('focus', update);
      window.removeEventListener('mc:xp-updated', update);
    };
  }, [user]);
  return (
    <>
      <header className="studio-header">
        <div className="studio-header-content">
          <Brand />
          <MainNav />
          <div className="studio-actions">
            {!isGuest && xp && xp.id === user?.id && (
              <Link
                to="/profile"
                className="studio-level"
                title={xp.next ? '下一级 ' + xp.next + ' XP' : '个人中心'}
              >
                <Star size={15} fill="currentColor" /> Lv.{xp.level} <span>{xp.total} XP</span>
                {xp.streak > 0 && (
                  <span>
                    <Flame size={14} /> {xp.streak}
                  </span>
                )}
              </Link>
            )}
            <InstrumentSelector compact />
            {isGuest && (
              <button className="studio-login" onClick={() => setAuth(true)}>
                <LogIn size={16} />
                登录
              </button>
            )}
          </div>
        </div>
      </header>
      <AuthModal isOpen={auth} onClose={() => setAuth(false)} />
    </>
  );
};
