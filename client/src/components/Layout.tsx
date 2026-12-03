import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, AlertTriangle, BarChart3, Building2, CalendarDays, CheckSquare, ClipboardList, LogOut, Menu, Settings, KeyRound, Users, X } from 'lucide-react';
import { logout, useAuth } from '@client/src/app/auth';
import { useTranslation } from 'react-i18next';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { LanguageSwitcher } from './LanguageSwitcher';

const workLinks = [
  { to: '/tasks', key: 'taskCenter', icon: ClipboardList },
  { to: '/exceptions', key: 'exceptionCenter', icon: AlertTriangle },
  { to: '/stats', key: 'overview', icon: BarChart3 },
] as const;
const configLinks = [
  { to: '/rooms', key: 'rooms', icon: Building2 },
  { to: '/items', key: 'items', icon: CheckSquare },
  { to: '/templates', key: 'templates', icon: Settings },
  { to: '/plans', key: 'plans', icon: CalendarDays },
  { to: '/users', key: 'userTitle', icon: Users },
  { to: '/reminder-settings', key: 'reminderSettingsTitle', icon: Settings },
] as const;

function Brand() {
  const { t } = useTranslation('ui');
  return <div className="brand"><div className="brand-mark"><Activity size={20} /></div><div><div className="brand-title">{t('brand')}</div><div className="brand-sub">{t('brandSubtitle')}</div></div></div>;
}
function Links({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation('ui');
  const { user } = useAuth();
  const group = (title: string, links: ReadonlyArray<{ to: string; key: string; icon: typeof ClipboardList }>) => <><div className="nav-section">{title}</div>{links.filter((link) => (link.to !== '/users' || user?.role === 'admin') && (link.to !== '/reminder-settings' || user?.role === 'admin')).map(({ to, key, icon: Icon }) => <NavLink key={to} to={to} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} />{t(key)}</NavLink>)}</>;
  return <nav>{group(t('workbench'), workLinks)}{group(t('assetConfig'), configLinks)}</nav>;
}
function UserFoot({ onLogout, onNavigate }: { onLogout: () => void; onNavigate?: () => void }) {
  const { user } = useAuth();
  const { t } = useTranslation('ui');
  const { field } = useLocalizedField();
  const displayName = field(user?.name, user?.nameTh, t('brand'));
  return <div className="sidebar-foot"><div className="user-chip"><div className="avatar">{displayName.slice(0, 1)}</div><div className="user-meta"><div className="user-name">{displayName}</div><div className="user-role">{user?.role === 'admin' ? t('admin') : t('inspector')}</div></div><button className="icon-button" aria-label={t('logout')} onClick={onLogout}><LogOut size={15} /></button></div><NavLink to="/account/password" onClick={onNavigate} className="nav-link account-password-link"><KeyRound size={17} />{t('passwordChangeTitle')}</NavLink><LanguageSwitcher /></div>;
}

export default function Layout() {
  const { t } = useTranslation('ui');
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const handleLogout = () => { logout(); navigate('/login', { replace: true }); };
  return <div className="app"><aside className="sidebar"><Brand /><div className="online-state"><span>●</span> {t('online')}</div><Links /><UserFoot onLogout={handleLogout} /></aside><div className="main"><header className="mobile-bar"><button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label={t('openNavigation')}><Menu size={21} /></button><Brand /><span className="mobile-spacer" /></header><main className="content"><Outlet /></main></div>{mobileOpen ? <div className="modal-backdrop mobile-drawer-backdrop" onClick={() => setMobileOpen(false)}><aside className="sidebar mobile-drawer" onClick={(event) => event.stopPropagation()}><div className="mobile-drawer-head"><Brand /><button className="icon-button" onClick={() => setMobileOpen(false)} aria-label={t('closeNavigation')}><X size={18} /></button></div><Links onNavigate={() => setMobileOpen(false)} /><UserFoot onLogout={handleLogout} onNavigate={() => setMobileOpen(false)} /></aside></div> : null}</div>;
}
