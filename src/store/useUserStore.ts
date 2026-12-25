import { guestOnboardingFields } from '../utils/onboarding';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { supabase } from '../lib/supabase';
import type { UserProfile } from '../lib/supabase';
import type { AuthChangeEvent, Session, Subscription, User } from '@supabase/supabase-js';
import { settleGameScore } from '../services/settlementService';

let authSubscription: Subscription | null = null;
let initializePromise: Promise<void> | null = null;

const fetchProfile = async (userId: string): Promise<UserProfile | null> => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
};

interface UserState {
  // Auth state
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  isGuest: boolean;
  
  // Onboarding state
  onboardingCompleted: boolean;
  needsOnboarding: boolean;
  onboardingSyncFailed: boolean;
  recoveryUserId: string | null;
  endRecovery: () => void;
  
  // Guest data (stored locally)
  guestData: {
    quizHighScore: number;
    quizBestStreak: number;
    singHighScore: number;
    singBestLevel: number;
    totalGames: number;
  };
  
  // Actions
  initialize: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ error: string | null; needsOnboarding?: boolean }>;
  signUpWithEmail: (email: string, password: string, username: string) => Promise<{ error: string | null; autoLoggedIn?: boolean; needsEmailVerification?: boolean }>;
  signOut: () => Promise<void>;
  updateGuestScore: (mode: 'quiz' | 'sing', score: number, level?: number, streak?: number) => void;
  syncGuestDataToCloud: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => void;
  refreshProfile: () => Promise<void>;
  checkOnboardingStatus: () => Promise<boolean>;
  setOnboardingCompleted: () => void;
}

export const useUserStore = create<UserState>()(
  persist(
    (set, get) => ({
      user: null,
      profile: null,
      isLoading: true,
      recoveryUserId: null,
      endRecovery: () => set({ recoveryUserId: null }),
      onboardingSyncFailed: false,
      isGuest: true,
      onboardingCompleted: false,
      needsOnboarding: false,
      
      guestData: {
        quizHighScore: 0,
        quizBestStreak: 0,
        singHighScore: 0,
        singBestLevel: 0,
        totalGames: 0,
      },
      
      initialize: async () => {
        if (initializePromise) return initializePromise;

        initializePromise = (async () => {
          try {
            const { data: { session } } = await supabase.auth.getSession();

            if (session?.user) {
              const profile = await fetchProfile(session.user.id);
              set({ user: session.user, profile, isGuest: false, isLoading: false });
            } else {
              set({ user: null, profile: null, isGuest: true, isLoading: false, onboardingSyncFailed: false });
            }

            if (!authSubscription) {
              const handleAuthChange = async (_event: AuthChangeEvent, nextSession: Session | null) => {
                const nextUser = nextSession?.user ?? null;
                if (!nextUser) {
                  set({ user: null, profile: null, isGuest: true, isLoading: false, onboardingSyncFailed: false });
                  return;
                }

                try {
                  const profile = await fetchProfile(nextUser.id);
                  set({ user: nextUser, profile, isGuest: false, isLoading: false });
                } catch (error) {
                  console.error('[UserStore] Failed to refresh auth profile:', error);
                  set({ user: nextUser, profile: null, isGuest: false, isLoading: false });
                }
              };

              const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
                void handleAuthChange(event, nextSession);
              });
              authSubscription = data.subscription;
            }
          } catch (error) {
            console.error('Failed to initialize auth:', error);
            set({ isLoading: false });
          } finally {
            initializePromise = null;
          }
        })();

        return initializePromise;
      },
      
      signInWithEmail: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        
        if (error) {
          return { error: error.message };
        }

        if (data.user) {
          let profile: UserProfile | null = null;
          try {
            profile = await fetchProfile(data.user.id);
          } catch (profileError) {
            console.error('[UserStore] Failed to load profile after sign in:', profileError);
          }
          set({ user: data.user, profile, isGuest: false, isLoading: false });
        }
        
        // Sync guest data after login
        await get().syncGuestDataToCloud();
        
        // Check onboarding status
        if (data.user) {
          const needsOnboarding = await get().checkOnboardingStatus();
          return { error: null, needsOnboarding };
        }
        
        return { error: null };
      },
      
      signUpWithEmail: async (email, password, username) => {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            // 存储用户名到 metadata，用于创建 profile
            data: {
              username,
            },
          },
        });
        
        if (error) {
          return { error: error.message };
        }
        
        // Create profile
        if (data.user && data.session) {
          await supabase.from('profiles').upsert({
            id: data.user.id,
            username,
          }, { onConflict: 'id' });
          
          const profile = await fetchProfile(data.user.id);
          set({ user: data.user, profile: profile || null, isGuest: false });
          await get().syncGuestDataToCloud();
          await get().checkOnboardingStatus();
          return { error: null, autoLoggedIn: true };
        }
        
        // 如果需要邮箱验证，返回相应提示
        return { error: null, needsEmailVerification: !data.session };
      },
      
      signOut: async () => {
        try {
          await supabase.auth.signOut();
        } catch (error) {
          console.error('[UserStore] signOut error:', error);
        }
        // 无论 API 调用是否成功，都清除本地状态
        set({ 
          user: null, 
          profile: null, 
          isGuest: true,
          onboardingCompleted: false,
          needsOnboarding: false,
        });
      },
      
      updateGuestScore: (mode, score, level = 1, streak = 0) => {
        const { guestData } = get();
        
        if (mode === 'quiz') {
          set({
            guestData: {
              ...guestData,
              quizHighScore: Math.max(guestData.quizHighScore, score),
              quizBestStreak: Math.max(guestData.quizBestStreak, streak),
              totalGames: guestData.totalGames + 1,
            }
          });
        } else {
          set({
            guestData: {
              ...guestData,
              singHighScore: Math.max(guestData.singHighScore, score),
              singBestLevel: Math.max(guestData.singBestLevel, level),
              totalGames: guestData.totalGames + 1,
            }
          });
        }
      },
      
      syncGuestDataToCloud: async () => {
        const { user, guestData } = get();
        if (!user) return;
        
        try {
          // Sync quiz high score
          if (guestData.quizHighScore > 0) {
            await settleGameScore('quiz', guestData.quizHighScore, 1, false);
          }
          
          // Sync sing high score
          if (guestData.singHighScore > 0) {
            await settleGameScore('sing', guestData.singHighScore, Math.max(1, guestData.singBestLevel), false);
          }
          
          // Guest lesson counts are not trusted reward evidence. They remain a
          // local product signal and are never converted directly into XP.
          localStorage.removeItem('guest_completed_lessons');
          
          set({
            guestData: {
              quizHighScore: 0,
              quizBestStreak: 0,
              singHighScore: 0,
              singBestLevel: 0,
              totalGames: 0,
            },
          });
        } catch (error) {
          console.error('[UserStore] Failed to sync guest data:', error);
          // 保留本地数据，下一次登录或刷新时可以重试。
        }
      },
      
      updateProfile: (updates) => {
        const { profile } = get();
        if (profile) {
          set({ profile: { ...profile, ...updates } });
        }
      },
      
      refreshProfile: async () => {
        const { user } = get();
        if (!user) return;
        
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle();
          
          if (profile) {
            set({ profile });
          }
        } catch (err) {
          console.error('Failed to refresh profile:', err);
        }
      },
      
      checkOnboardingStatus: async () => {
        const { user } = get();
        if (!user) {
          // 游客：检查本地存储
          const completed = localStorage.getItem('onboarding_completed') === 'true';
          set({ onboardingCompleted: completed, needsOnboarding: !completed });
          return !completed;
        }
        
        try {
          const { data, error } = await supabase.from('user_onboarding')
            .select('onboarding_completed').eq('user_id', user.id).maybeSingle();
          if (error) throw error;
          if (get().user?.id !== user.id) return false;
          if (data) {
            const completed = !!data.onboarding_completed;
            set({ onboardingCompleted: completed, needsOnboarding: !completed, onboardingSyncFailed: false });
            return !completed;
          }
          const { count, error: progressError } = await supabase.from('user_lesson_progress')
            .select('lesson_id', { count: 'exact', head: true }).eq('user_id', user.id);
          if (progressError) throw progressError;
          if (get().user?.id !== user.id) return false;
          const guestCompleted = localStorage.getItem('onboarding_completed') === 'true';
          if (!count && !guestCompleted) {
            set({ onboardingCompleted: false, needsOnboarding: true, onboardingSyncFailed: false });
            return true;
          }
          const { error: saveError } = await supabase.from('user_onboarding').upsert({
            user_id: user.id,
            onboarding_completed: true,
            onboarding_completed_at: new Date().toISOString(),
            ...(guestCompleted ? guestOnboardingFields(localStorage) : { ability_level: 'intermediate' }),
          }, { onConflict: 'user_id', ignoreDuplicates: true });
          if (saveError) throw saveError;
          if (get().user?.id === user.id) {
            set({ onboardingCompleted: true, needsOnboarding: false, onboardingSyncFailed: false });
          }
          return false;
        } catch {
          if (get().user?.id === user.id) {
            set({ onboardingSyncFailed: true, needsOnboarding: false });
          }
          return false;
        }
      },

      setOnboardingCompleted: () => {
        set({ onboardingCompleted: true, needsOnboarding: false, onboardingSyncFailed: false });
      },
    }),
    {
      name: 'melody-challenger-user',
      partialize: (state) => ({ guestData: state.guestData }),
    }
  )
);


// Subscribe synchronously so a recovery redirect cannot finish before React mounts.
// A path or URL parameter alone must never enable the password update screen.
const recovery = supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) {
    useUserStore.setState({ recoveryUserId: session.user.id });
  } else if (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' &&
    session?.user.id !== useUserStore.getState().recoveryUserId)) {
    useUserStore.getState().endRecovery();
  }
});
if (import.meta.hot) import.meta.hot.dispose(() => {
  recovery.data.subscription.unsubscribe();
  authSubscription?.unsubscribe();
});
