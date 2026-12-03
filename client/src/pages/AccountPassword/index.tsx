import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, ArrowRight, LogOut } from 'lucide-react';
import { changeOwnPassword } from '@client/src/api/users';
import { errorMessage, localizedError } from '@client/src/api/http';
import { logout, replaceSession, safeTaskReturnPath, useAuth } from '@client/src/app/auth';
import { LanguageSwitcher } from '@client/src/components/LanguageSwitcher';

export default function AccountPasswordPage() {
  const { t } = useTranslation(['ui', 'common', 'validation']);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const returnTo = safeTaskReturnPath((state as { returnTo?: unknown } | null)?.returnTo);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentPassword || !newPassword || !confirmation) { setError(localizedError('passwordFieldsRequired', 'validation')); return; }
    if (newPassword !== confirmation) { setError(localizedError('passwordMismatch', 'validation')); return; }
    setBusy(true); setError(null);
    try {
      const result = await changeOwnPassword({ currentPassword, newPassword });
      replaceSession(result);
      setCurrentPassword(''); setNewPassword(''); setConfirmation('');
      navigate(returnTo, { replace: true });
    } catch (changeError) { setError(changeError); }
    finally { setBusy(false); }
  }
  return <div className="password-page"><div className="password-top"><div className="brand"><div className="brand-mark"><Activity size={20} /></div><div><div className="brand-title">{t('brand')}</div><div className="brand-sub">{t('brandSubtitle')}</div></div></div><LanguageSwitcher /></div><form noValidate className="login-form password-form" onSubmit={(event) => void submit(event)}><div className="eyebrow">{t('secureSignIn')}</div><h1 className="page-title">{t('passwordChangeTitle')}</h1><p className="page-desc">{t(user?.mustChangePassword ? 'passwordFirstLoginDescription' : 'passwordSelfDescription')}</p><div className="form-stack"><div className="field"><label htmlFor="current-password">{t('currentPassword')}</label><input id="current-password" className="input" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></div><div className="field"><label htmlFor="new-password">{t('newPassword')}</label><input id="new-password" className="input" type="password" autoComplete="new-password" required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></div><div className="field"><label htmlFor="confirm-password">{t('confirmPassword')}</label><input id="confirm-password" className="input" type="password" autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div><p className="page-desc">{t('passwordRules')}</p>{error ? <div className="form-error" role="alert">{errorMessage(error)}</div> : null}<button className="btn btn-primary btn-block" disabled={busy} type="submit">{t(busy ? 'passwordChanging' : 'passwordChangeSubmit')}<ArrowRight size={16} /></button>{user?.mustChangePassword ? <button className="btn btn-ghost btn-block" type="button" onClick={() => { logout(); navigate('/login', { replace: true }); }}><LogOut size={16} />{t('logout')}</button> : <button className="btn btn-ghost btn-block" type="button" onClick={() => navigate('/tasks')}>{t('passwordBack')}</button>}</div></form></div>;
}
