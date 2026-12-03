import { FormEvent, useEffect, useState } from 'react';
import { Activity, ArrowRight, CheckCircle2, ShieldCheck, Wifi } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { axiosForBackend, errorMessage } from '@client/src/api/http';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@client/src/components/LanguageSwitcher';
import { replaceSession, safeTaskReturnPath, useAuth } from '@client/src/app/auth';

export default function LoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const returnTo = safeTaskReturnPath((state as { returnTo?: unknown } | null)?.returnTo);
  const { t } = useTranslation('ui');
  const { user, loading: authLoading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { if (!authLoading && user) navigate(user.mustChangePassword ? '/account/password' : returnTo, { replace: true, state: { returnTo } }); }, [authLoading, user, navigate, returnTo]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { data } = await axiosForBackend.post('/api/auth/login', { username, password });
      replaceSession(data);
      navigate(data.user.mustChangePassword ? '/account/password' : returnTo, { replace: true, state: { returnTo } });
    } catch (loginError) { setError(loginError); }
    finally { setLoading(false); }
  }

  return <div className="login-page">
    <div style={{ position: 'absolute', top: 16, right: 16, zIndex: 2 }}><LanguageSwitcher /></div>
    <section className="login-hero">
      <div className="brand"><div className="brand-mark"><Activity size={21} /></div><div><div className="brand-title">{t('brand')}</div><div className="brand-sub">{t('brandSubtitle')}</div></div></div>
      <div className="login-copy"><div className="eyebrow" style={{ color: '#61e2db' }}>{t('operationsConsole')}</div><h1>{t('heroTitle')}<br /><span>{t('heroTitleAccent')}</span></h1><p>{t('heroDescription')}</p><div className="login-features"><div><CheckCircle2 size={17} />{t('featureProgress')}</div><div><ShieldCheck size={17} />{t('featureTraceability')}</div><div><Wifi size={17} />{t('featureOffline')}</div></div></div>
      <div className="login-hero-foot">{t('loginFooter')}</div>
    </section>
    <section className="login-form-wrap"><form className="login-form" onSubmit={submit}><div className="login-mobile-brand"><Activity size={22} />{t('brand')}</div><div className="eyebrow">{t('secureSignIn')}</div><h2>{t('signIn')}</h2><p className="page-desc">{t('loginDescription')}</p><div className="form-stack"><div className="field"><label htmlFor="username">{t('username')}</label><input className="input" id="username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" /></div><div className="field"><label htmlFor="password">{t('password')}</label><input className="input" id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" /></div>{error ? <div className="form-error">{errorMessage(error)}</div> : null}<button className="btn btn-primary btn-block" type="submit" disabled={loading}>{loading ? t('loadingLogin') : <>{t('signInAndViewTasks')} <ArrowRight size={16} /></>}</button></div><div className="login-hint">{t('bootstrapHelp')}</div></form></section>
  </div>;
}
