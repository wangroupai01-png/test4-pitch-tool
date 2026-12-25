import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Compete } from './Compete';
const { guest } = vi.hoisted(() => ({ guest: { value: true } }));
vi.mock('../store/useUserStore', () => ({ useUserStore: () => ({ isGuest: guest.value }) }));
vi.mock('../components/game/Leaderboard', () => ({
  Leaderboard: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div>排行已打开</div> : null),
}));
vi.mock('../components/auth/LoginPrompt', () => ({
  LoginPrompt: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div>需要登录</div> : null),
}));
afterEach(cleanup);
const open = () =>
  render(
    <MemoryRouter initialEntries={['/compete']}>
      <Routes>
        <Route path="/compete" element={<Compete />} />
        <Route path="/daily-challenge" element={<div>今日挑战页面</div>} />
        <Route path="/league" element={<div>成长页面</div>} />
        <Route path="/friends" element={<div>好友页面</div>} />
      </Routes>
    </MemoryRouter>,
  );
describe('competition entry access', () => {
  it('lets guests open the daily challenge without requiring registration', () => {
    guest.value = true;
    open();
    expect(screen.getByText(/登录后可保存成绩/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '开始挑战' }));
    expect(screen.getByText('今日挑战页面')).toBeInTheDocument();
    expect(screen.queryByText('需要登录')).not.toBeInTheDocument();
  });
  it('still gates the leaderboard for guests and opens it for signed-in players', () => {
    guest.value = true;
    const view = open();
    fireEvent.click(screen.getByText('查看全服玩家排名'));
    expect(screen.getByText('需要登录')).toBeInTheDocument();
    view.unmount();
    guest.value = false;
    open();
    fireEvent.click(screen.getByText('查看全服玩家排名'));
    expect(screen.getByText('排行已打开')).toBeInTheDocument();
  });
  it('keeps growth and friend destinations intact', () => {
    guest.value = true;
    const view = open();
    fireEvent.click(screen.getByRole('button', { name: /成长等级/ }));
    expect(screen.getByText('成长页面')).toBeInTheDocument();
    view.unmount();
    open();
    fireEvent.click(screen.getByRole('button', { name: /好友PK/ }));
    expect(screen.getByText('好友页面')).toBeInTheDocument();
  });
});
