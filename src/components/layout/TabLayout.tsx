import { NavLink, Outlet } from 'react-router-dom';
import { BookOpen, Headphones, NotebookTabs, Trophy, User } from 'lucide-react';
const tabs = [
  { path: '/learn', label: '学习', icon: BookOpen },
  { path: '/practice', label: '练习', icon: Headphones },
  { path: '/notebook', label: '错音本', icon: NotebookTabs },
  { path: '/compete', label: '竞技', icon: Trophy },
  { path: '/profile', label: '我的', icon: User },
];

export const MainNav = ({ mobile = false }: { mobile?: boolean }) => (
  <nav aria-label="主导航" className={mobile ? 'studio-nav studio-mobile' : 'studio-nav studio-desktop'}>
    {tabs.map(({ path, label, icon: Icon }) => (
      <NavLink
        key={path}
        to={path}
        aria-label={label}
        className={({ isActive }) => (isActive ? 'active' : '')}
      >
        <Icon size={19} aria-hidden="true" />
        <span>{label}</span>
      </NavLink>
    ))}
  </nav>
);

export const TabLayout = () => (
  <div className="tab-page">
    <Outlet />
    <MainNav mobile />
  </div>
);
