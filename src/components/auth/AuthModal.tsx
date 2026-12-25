import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mail, Lock, User, LogIn, UserPlus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Button } from '../ui/Button';
import { useUserStore } from '../../store/useUserStore';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal = ({ isOpen, onClose }: AuthModalProps) =>
  isOpen ? <AuthForm onClose={onClose} /> : null;

const AuthForm = ({ onClose }: Pick<AuthModalProps, 'onClose'>) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  
  const { signInWithEmail, signUpWithEmail } = useUserStore();
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + '/reset-password',
        });
        if (error) setError('暂时无法发送重置邮件，请稍后重试。');
        else setSuccess(true);
      } else if (mode === 'login') {
        const result = await signInWithEmail(email, password);
        if (result.error) {
          setError(result.error);
        } else {
          onClose();
          // 如果需要引导，跳转到引导页面
          if (result.needsOnboarding) {
            navigate('/onboarding');
          }
        }
      } else {
        if (!username.trim()) {
          setError('请输入用户名');
          setLoading(false);
          return;
        }
        const result = await signUpWithEmail(email, password, username);
        if (result.error) {
          setError(result.error);
        } else if (result.autoLoggedIn) {
          // 邮箱验证已禁用，直接登录成功
          onClose();
        } else if (result.needsEmailVerification) {
          // 需要邮箱验证
          setSuccess(true);
        } else {
          // 其他情况，尝试关闭弹窗
          onClose();
        }
      }
    } catch {
      setError('操作失败，请重试');
    } finally {
      setLoading(false);
    }
  };
  
  const MotionDiv = motion.div as any;
  
  return (
    <AnimatePresence>

        <MotionDiv
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4"
          onClick={loading ? undefined : onClose}
        >
          <MotionDiv
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            className="bg-white border-3 border-dark rounded-2xl shadow-neo p-6 md:p-8 w-full max-w-md relative"
          >
            {/* Close Button */}
            <button
              aria-label="关闭" onClick={onClose}
              className="absolute top-4 right-4 p-2 hover:bg-slate-100 rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            
            {success ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mx-auto mb-4 border-3 border-dark">
                  <Mail className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-2xl font-black mb-2">{mode === 'reset' ? '请查看邮箱' : '验证邮件已发送！'}</h2>
                <p className="text-slate-600 mb-6">
                  {mode === 'reset' ? '如果该邮箱已注册，请使用邮件中的链接设置新密码。' : <>请检查你的邮箱 <strong>{email}</strong> 并点击验证链接完成注册。</>}
                </p>
                <Button onClick={loading ? undefined : onClose}>知道了</Button>
              </div>
            ) : (
              <>
                {/* Title */}
                <h2 className="text-2xl md:text-3xl font-black mb-6 text-center">
                  {mode === 'login' ? '欢迎回来' : mode === 'reset' ? '找回密码' : '创建账号'}
                </h2>
                
                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === 'register' && (
                    <div>
                      <label className="block text-sm font-bold text-slate-600 mb-1">用户名</label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="你的昵称"
                          className="w-full pl-10 pr-4 py-3 border-3 border-dark rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      </div>
                    </div>
                  )}
                  
                  <div>
                    <label className="block text-sm font-bold text-slate-600 mb-1">邮箱</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="your@email.com"
                        required
                        className="w-full pl-10 pr-4 py-3 border-3 border-dark rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>
                  
                  {mode !== 'reset' && <div>
                    <label className="block text-sm font-bold text-slate-600 mb-1">密码</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={6}
                        className="w-full pl-10 pr-4 py-3 border-3 border-dark rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>}
                  {mode === 'login' && <button type="button" disabled={loading} className="text-primary font-bold text-sm" onClick={() => { setPassword(''); setError(null); setMode('reset'); }}>忘记密码？</button>}

                  {error && (
                    <div className="bg-red-50 border-2 border-red-200 text-red-600 px-4 py-2 rounded-lg text-sm font-bold">
                      {error}
                    </div>
                  )}
                  
                  <Button
                    type="submit"
                    fullWidth
                    disabled={loading}
                    className="!mt-6"
                  >
                    {loading ? (
                      '处理中...'
                    ) : mode === 'reset' ? '发送重置邮件' : mode === 'login' ? (
                      <>
                        <LogIn className="w-5 h-5" />
                        登录
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-5 h-5" />
                        注册
                      </>
                    )}
                  </Button>
                </form>
                
                {/* Switch Mode */}
                <div className="mt-6 text-center">
                  <span className="text-slate-500 font-bold">
                    {mode === 'login' ? '还没有账号？' : '已有账号？'}
                  </span>
                  <button
                    disabled={loading}
                    onClick={() => {
                      setPassword('');
                      setMode(mode === 'login' ? 'register' : 'login');
                      setError(null);
                    }}
                    className="ml-2 text-primary font-black hover:underline"
                  >
                    {mode === 'login' ? '立即注册' : '去登录'}
                  </button>
                </div>
              </>
            )}
          </MotionDiv>
        </MotionDiv>
    </AnimatePresence>
  );
};
