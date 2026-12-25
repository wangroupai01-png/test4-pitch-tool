import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Button } from '../components/ui/Button';
import { useUserStore } from '../store/useUserStore';

export const ResetPassword = () => {
  const { user, isLoading, recoveryUserId, endRecovery } = useUserStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const allowed = !!user && user.id === recoveryUserId;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!allowed || busy) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get('password') || '');
    if (password !== fields.get('repeat')) return setError('两次密码不一致，请重新输入。');
    setBusy(true);
    setError('');
    try {
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error || data.user?.id !== recoveryUserId) throw error;
      setDone(true);
      endRecovery();
    } catch {
      setError('未能更新密码。请尝试不同的新密码，或重新申请重置链接。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="max-w-md mx-auto p-5">
      <section className="bg-white rounded-2xl border-2 border-dark p-6 shadow-neo">
        <h1 className="text-2xl font-black mb-5">设置新密码</h1>
        {done ? (
          <p role="status">密码已更新。</p>
        ) : isLoading ? (
          <p>正在验证链接…</p>
        ) : !allowed ? (
          <p role="alert">重置链接无效或已过期，请从登录窗口重新申请。</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="break-all">当前账号 {user.email}</p>
            {['password', 'repeat'].map((key, index) => (
              <label className="block font-bold" key={key}>
                {index ? '确认新密码' : '新密码'}
                <input
                  required
                  name={key}
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  className="mt-1 w-full rounded-xl border-2 border-dark p-3"
                />
              </label>
            ))}
            {error && (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            )}
            <Button fullWidth type="submit" disabled={busy}>
              {busy ? '正在保存…' : '更新密码'}
            </Button>
          </form>
        )}
        <Link onClick={endRecovery} className="mt-5 block text-primary font-bold" to="/profile">
          返回个人中心
        </Link>
      </section>
    </main>
  );
};
