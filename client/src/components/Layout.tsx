import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, AlertTriangle, BarChart3, Building2, CalendarDays, CheckSquare, ClipboardList, LogOut, Menu, Settings, X } from 'lucide-react';
import { logout, useAuth } from '@client/src/app/auth';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from './LanguageSwitcher';

const workLinks = [
  { to: '/tasks', label: '任务中心', icon: ClipboardList },
  { to: '/exceptions', label: '异常中心', icon: AlertTriangle },
  { to: '/stats', label: '运行概览', icon: BarChart3 },
];
const configLinks = [
  { to: '/rooms', label: '机房资产', icon: Building2 },
  { to: '/items', label: '点检项目', icon: CheckSquare },
  { to: '/templates', label: '检查模板', icon: Settings },
  { to: '/plans', label: '巡检计划', icon: CalendarDays },
];

function Brand() { const { t } = useTranslation('ui'); return <div className="brand"><div className="brand-mark"><Activity size={20} /></div><div><div className="brand-title">{t('brand')}</div><div className="brand-sub">DC INSPECT OPS</div></div></div>; }
function Links({ onNavigate }: { onNavigate?: () => void }) { const { t } = useTranslation('ui'); const group = (title: string, links: typeof workLinks) => <><div className="nav-section">{title}</div>{links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} />{t(label)}</NavLink>)}</>; return <nav>{group(t('workbench'), workLinks.map((link) => ({ ...link, label: link.to === '/tasks' ? 'taskCenter' : link.to === '/exceptions' ? 'exceptionCenter' : 'overview' })))}{group(t('assetConfig'), configLinks.map((link) => ({ ...link, label: link.to === '/rooms' ? 'rooms' : link.to === '/items' ? 'items' : link.to === '/templates' ? 'templates' : 'plans' })) )}</nav>; }
function UserFoot({ onLogout }: { onLogout: () => void }) { const { user } = useAuth(); const { t } = useTranslation('ui'); return <div className="sidebar-foot"><div className="user-chip"><div className="avatar">{user?.name?.slice(0, 1) ?? '巡'}</div><div className="user-meta"><div className="user-name">{user?.name ?? t('brand')}</div><div className="user-role">{user?.role === 'admin' ? t('admin') : t('inspector')}</div></div><button className="icon-button" aria-label={t('logout')} onClick={onLogout}><LogOut size={15} /></button></div><LanguageSwitcher /></div>; }

export default function Layout() {
  const { t } = useTranslation('ui');
  const [mobileOpen, setMobileOpen] = useState(false); const navigate = useNavigate();
  const handleLogout = () => { logout(); navigate('/login', { replace: true }); };
  return <div className="app"><aside className="sidebar"><Brand /><div style={{ margin: '0 12px 12px', padding: '10px 12px', border: '1px solid rgba(255,255,255,.08)', borderRadius: 10, color: '#a9b5ca', fontSize: 11 }}><span style={{ color: '#56d7d1' }}>●</span> {t('online')}</div><Links /><UserFoot onLogout={handleLogout} /></aside><div className="main"><header className="mobile-bar"><button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label={t('openNavigation')}><Menu size={21} /></button><Brand /><span style={{ width: 36 }} /></header><main className="content"><Outlet /></main></div>{mobileOpen ? <div className="modal-backdrop" style={{ justifyItems: 'start', alignItems: 'stretch', padding: 0 }} onClick={() => setMobileOpen(false)}><aside className="sidebar" style={{ display: 'flex', width: 280, minHeight: '100vh' }} onClick={(event) => event.stopPropagation()}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}><Brand /><button className="icon-button" onClick={() => setMobileOpen(false)} aria-label={t('closeNavigation')}><X size={18} /></button></div><Links onNavigate={() => setMobileOpen(false)} /><UserFoot onLogout={handleLogout} /></aside></div> : null}</div>;
}
